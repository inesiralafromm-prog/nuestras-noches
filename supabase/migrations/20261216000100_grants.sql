-- Permisos de tabla explícitos para usuarios con sesión (las filas visibles
-- siguen limitadas por las políticas RLS de cada tabla).
grant usage on schema public to authenticated;
grant select on public.families to authenticated;
grant select on public.members to authenticated;
grant update (name) on public.members to authenticated;
grant select, insert, update, delete on public.docs to authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
revoke all on public.families, public.members, public.docs, public.push_subscriptions from anon;
