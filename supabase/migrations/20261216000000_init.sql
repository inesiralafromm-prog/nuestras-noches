-- Nuestras noches: esquema inicial.
-- Cada familia es un espacio privado. Solo sus miembros (personas que entraron
-- con su correo y se unieron con el código de invitación) pueden leer y
-- escribir sus datos. Las reglas las impone la base (RLS), no la app.

create extension if not exists pg_net;
create extension if not exists pg_cron;

-- Familias -------------------------------------------------------------------
create table public.families (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users (id) on delete cascade,
  invite_code text not null unique,
  created_at timestamptz not null default now()
);

create table public.members (
  family_id uuid not null references public.families (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null default '',
  joined_at timestamptz not null default now(),
  primary key (family_id, user_id)
);
create index members_user_idx on public.members (user_id);

-- Documentos: una fila por registro (ruta → datos JSON) ----------------------
create table public.docs (
  family_id uuid not null references public.families (id) on delete cascade,
  path text not null check (length(path) between 1 and 300),
  data jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  primary key (family_id, path)
);

-- Suscripciones push (una por dispositivo) ------------------------------------
create table public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  subscription jsonb not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index push_family_idx on public.push_subscriptions (family_id);

-- Avisos ya enviados (para no repetir) — solo accesible para el servidor
create table public.push_log (
  family_id uuid not null references public.families (id) on delete cascade,
  key text not null,
  sent_at timestamptz not null default now(),
  primary key (family_id, key)
);

-- Configuración del servidor (URL de la función y secreto). Sin políticas: nadie
-- la puede leer desde la app.
create table public.app_config (
  key text primary key,
  value text not null
);

-- Permisos ------------------------------------------------------------------
create or replace function public.is_member(f uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.members where family_id = f and user_id = auth.uid());
$$;

alter table public.families enable row level security;
alter table public.members enable row level security;
alter table public.docs enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.push_log enable row level security;
alter table public.app_config enable row level security;

create policy "familia: ver la propia" on public.families for select to authenticated using (public.is_member(id));

create policy "miembros: ver los de mi familia" on public.members for select to authenticated using (public.is_member(family_id));
create policy "miembros: cambiar mi nombre" on public.members for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "docs: leer" on public.docs for select to authenticated using (public.is_member(family_id));
create policy "docs: crear" on public.docs for insert to authenticated with check (public.is_member(family_id));
create policy "docs: editar" on public.docs for update to authenticated using (public.is_member(family_id)) with check (public.is_member(family_id));
create policy "docs: borrar" on public.docs for delete to authenticated using (public.is_member(family_id));

create policy "push: las mías" on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.is_member(family_id));

revoke all on public.push_log from anon, authenticated;
revoke all on public.app_config from anon, authenticated;

-- Crear y unirse a una familia ------------------------------------------------
create or replace function public.create_family()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  fid uuid;
  code text;
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if auth.uid() is null then
    raise exception 'Necesitás iniciar sesión';
  end if;
  -- si ya pertenece a una familia, devuelve esa
  select family_id into fid from public.members where user_id = auth.uid() limit 1;
  if fid is not null then
    return fid;
  end if;
  loop
    code := '';
    for i in 1..8 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.families where invite_code = code);
  end loop;
  insert into public.families (created_by, invite_code) values (auth.uid(), code) returning id into fid;
  insert into public.members (family_id, user_id, name)
    values (fid, auth.uid(), coalesce((select email from auth.users where id = auth.uid()), ''));
  return fid;
end;
$$;

create or replace function public.join_family(p_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  fid uuid;
begin
  if auth.uid() is null then
    raise exception 'Necesitás iniciar sesión';
  end if;
  select id into fid from public.families where invite_code = upper(trim(p_code));
  if fid is null then
    return null;
  end if;
  insert into public.members (family_id, user_id, name)
    values (fid, auth.uid(), coalesce((select email from auth.users where id = auth.uid()), ''))
    on conflict do nothing;
  return fid;
end;
$$;

revoke execute on function public.create_family() from anon, public;
revoke execute on function public.join_family(text) from anon, public;
grant execute on function public.create_family() to authenticated;
grant execute on function public.join_family(text) to authenticated;

-- Tiempo real -----------------------------------------------------------------
alter publication supabase_realtime add table public.docs;

-- Notificaciones: llamar a la función "notify" ---------------------------------
create or replace function public.call_notify(body jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  url text;
  secret text;
begin
  select value into url from public.app_config where key = 'notify_url';
  select value into secret from public.app_config where key = 'notify_secret';
  if url is null or secret is null then
    return; -- todavía sin configurar
  end if;
  perform net.http_post(
    url := url,
    body := body,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-notify-secret', secret),
    timeout_milliseconds := 8000
  );
end;
$$;
revoke execute on function public.call_notify(jsonb) from anon, authenticated, public;

-- Al registrar un despertar o un relevo, avisar a la otra persona
create or replace function public.on_event_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.path like 'months/%/events/%'
     and (new.data ->> 'kind') in ('waking', 'handoff')
     and coalesce((new.data ->> 'deleted')::boolean, false) = false
     and (tg_op = 'INSERT' or old.data ->> 'kind' is distinct from new.data ->> 'kind') then
    perform public.call_notify(jsonb_build_object('type', 'event', 'family_id', new.family_id, 'by', new.updated_by, 'event', new.data));
  end if;
  return new;
end;
$$;

create trigger docs_event_notify
  after insert or update on public.docs
  for each row execute function public.on_event_change();

-- Cada 5 minutos: avisos programados (registro abierto, rutina, turnos…)
select cron.schedule('nn-tick', '*/5 * * * *', $$ select public.call_notify('{"type":"tick"}'::jsonb) $$);
