// Edge Function "notify": envía las notificaciones push.
//  - type "event": la llama la base cuando alguien registra un despertar o un relevo.
//  - type "tick":  la llama pg_cron cada 5 minutos para los avisos programados.
//  - type "test":  la llama la app (con la sesión de la persona) para probar.
// Las claves privadas (VAPID y el secreto compartido) viven solo acá, como
// secretos de Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const SECRET = Deno.env.get('NOTIFY_SECRET') || '';
const VAPID_PUBLIC = Deno.env.get('VAPID_PUBLIC_KEY') || '';
const VAPID_PRIVATE = Deno.env.get('VAPID_PRIVATE_KEY') || '';
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') || 'https://inesiralafromm-prog.github.io'; // Apple rechaza direcciones .invalid
const APP_URL = Deno.env.get('APP_URL') || './';

webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// --- hora de Montevideo (UTC−3 fija, sin horario de verano) ------------------
const MIN = 60_000;
const OFFSET = -180;
const local = (t: number) => new Date(t + OFFSET * MIN);
const minuteOfDay = (t: number) => {
  const d = local(t);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
};
const dayKey = (t: number) => local(t).toISOString().slice(0, 10);
const monthKey = (t: number) => local(t).toISOString().slice(0, 7);
const hhmm = (t: number) => local(t).toISOString().slice(11, 16);
const toMin = (s?: string) => {
  const m = /(\d{1,2}):(\d{2})/.exec(s || '');
  return m ? +m[1] * 60 + +m[2] : NaN;
};
const inRange = (m: number, from: string, to: string) => {
  const a = toMin(from);
  const b = toMin(to);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  return a > b ? m >= a || m < b : m >= a && m < b;
};
const dur = (ms: number) => {
  const t = Math.round(ms / MIN);
  const h = Math.floor(t / 60);
  const m = t % 60;
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
};
const monthsOld = (birth: string, now: number) => {
  const [y, mo, d] = birth.split('-').map(Number);
  const n = local(now);
  let m = (n.getUTCFullYear() - y) * 12 + (n.getUTCMonth() + 1 - mo);
  if (n.getUTCDate() < d) m--;
  return Math.max(0, m);
};
// mismo criterio orientativo que la app (sleep.ts → wakeWindowRange)
const wakeWindowLow = (months: number) => (months < 4 ? 60 : months < 5 ? 90 : months < 9 ? 120 : months < 13 ? 150 : months < 18 ? 180 : 240);

type Prefs = { notify: Record<string, boolean>; quietFrom: string; quietTo: string };
const DEFAULT_NOTIFY: Record<string, boolean> = { cansancio: true, rutina: true, abierto: true, programa: true, relevo: true, resumen: true, pareja: false, comidas: true, salud: true };

type Ctx = {
  familyId: string;
  members: string[];
  prefs: Record<string, Prefs>;
  names: Record<string, string>;
  baby: string;
  now: number;
};

async function loadCtx(familyId: string, now: number): Promise<Ctx & { docs: Map<string, any> }> {
  const [{ data: mem }, { data: rows }] = await Promise.all([
    admin.from('members').select('user_id').eq('family_id', familyId),
    admin
      .from('docs')
      .select('path,data')
      .eq('family_id', familyId)
      .or(
        [
          'path.eq.family/profile',
          'path.eq.program/state',
          'path.eq.feeding/settings',
          `path.eq.mealPlan/${dayKey(now)}`,
          'path.like.data/users/%',
          'path.like.shifts/%',
          'path.like.programDays/%',
          'path.like.meds/%',
          'path.like.appointments/%',
          `path.like.medDoses/${dayKey(now)}__%`,
        ].join(','),
      ),
  ]);
  const docs = new Map<string, any>((rows || []).map((r) => [r.path, r.data]));
  const fam = docs.get('family/profile') || {};
  const members = (mem || []).map((m) => m.user_id as string);
  const prefs: Record<string, Prefs> = {};
  for (const u of members) {
    const p = docs.get(`data/users/${u}/prefs`) || {};
    prefs[u] = { notify: { ...DEFAULT_NOTIFY, ...(p.notify || {}) }, quietFrom: p.quietFrom || '22:00', quietTo: p.quietTo || '07:00' };
  }
  const names: Record<string, string> = {};
  for (const [id, m] of Object.entries<any>(fam.members || {})) names[id] = m.nickname;
  return { familyId, members, prefs, names, baby: fam.babyName || 'el bebé', now, docs };
}

async function loadEvents(familyId: string, now: number) {
  const months = [monthKey(now), monthKey(now - 32 * 24 * 60 * MIN)];
  const { data } = await admin
    .from('docs')
    .select('data')
    .eq('family_id', familyId)
    .or(months.map((m) => `path.like.months/${m}/events/%`).join(','));
  return (data || []).map((r) => r.data).filter((e: any) => e && !e.deleted) as any[];
}

type Msg = { title: string; body: string; tag?: string; url?: string };

/** Envía a las personas indicadas, respetando sus preferencias. Devuelve cuántas notificaciones salieron. */
async function send(ctx: Ctx, to: string[], flag: string, msg: Msg, opts: { key?: string; ignoreQuiet?: boolean } = {}) {
  const m = minuteOfDay(ctx.now);
  const who = to.filter((u) => {
    const p = ctx.prefs[u];
    if (!p) return false;
    if (!p.notify[flag]) return false;
    if (!opts.ignoreQuiet && inRange(m, p.quietFrom, p.quietTo)) return false;
    return true;
  });
  if (!who.length) return 0;
  if (opts.key) {
    const { data } = await admin.from('push_log').upsert({ family_id: ctx.familyId, key: opts.key }, { onConflict: 'family_id,key', ignoreDuplicates: true }).select('key');
    if (!data || !data.length) return 0; // ya se había enviado
  }
  return deliver(ctx.familyId, who, msg);
}

async function deliver(familyId: string | null, users: string[], msg: Msg) {
  let q = admin.from('push_subscriptions').select('endpoint, subscription').in('user_id', users);
  if (familyId) q = q.eq('family_id', familyId);
  const { data: subs } = await q;
  let n = 0;
  await Promise.all(
    (subs || []).map(async (s) => {
      try {
        await webpush.sendNotification(s.subscription, JSON.stringify({ ...msg, url: msg.url || APP_URL + '#hoy' }), { TTL: 60 * 60, urgency: 'high' });
        n++;
      } catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) await admin.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
        else console.error('push', e?.statusCode, e?.body || e?.message);
      }
    }),
  );
  return n;
}

// --- eventos ------------------------------------------------------------------
async function onEvent(body: any) {
  const now = Date.now();
  const e = body.event || {};
  const by: string = body.by || e.updatedBy || e.by;
  const ctx = await loadCtx(body.family_id, now);
  const who = ctx.names[by] || 'La otra persona';
  if (e.kind === 'handoff' && e.to && e.to !== by) {
    return send(ctx, [e.to], 'relevo', { title: 'Te toca 🌙', body: `${who} te pasó el turno${e.notes ? `: ${e.notes}` : '.'}`, tag: 'relevo' }, { key: `handoff:${e.id}`, ignoreQuiet: true });
  }
  if (e.kind === 'waking' && e.end === null && now - e.start < 20 * MIN) {
    const others = ctx.members.filter((u) => u !== by);
    return send(ctx, others, 'pareja', { title: `${ctx.baby} se despertó`, body: `A las ${hhmm(e.start)}. Lo registró ${who}.`, tag: 'despertar' }, { key: `waking:${e.id}` });
  }
  return 0;
}

// --- avisos programados ---------------------------------------------------------
async function tickFamily(familyId: string, now: number) {
  const ctx = await loadCtx(familyId, now);
  const fam = ctx.docs.get('family/profile');
  if (!fam) return 0;
  const events = await loadEvents(familyId, now);
  const m = minuteOfDay(now);
  const today = dayKey(now);
  let n = 0;
  const all = ctx.members;

  // 1. Registros abiertos hace demasiado
  for (const e of events.filter((x) => x.end === null)) {
    const lim = e.kind === 'nap' ? 180 : e.kind === 'night' ? 900 : e.kind === 'feed' ? 90 : e.kind === 'waking' ? 120 : 360;
    if (now - e.start > lim * MIN) {
      const what = e.kind === 'nap' ? 'La siesta' : e.kind === 'night' ? 'La noche' : e.kind === 'feed' ? 'La toma' : e.kind === 'waking' ? 'El despertar' : 'Un registro';
      n += await send(ctx, all, 'abierto', { title: '¿Sigue en curso?', body: `${what} lleva ${dur(now - e.start)} abierto. Si ya terminó, corregí la hora desde la app.`, tag: 'abierto', url: APP_URL + '#registro' }, { key: `open:${e.id}`, ignoreQuiet: true });
    }
  }

  const sleeps = events.filter((x) => x.kind === 'nap' || x.kind === 'night').sort((a, b) => a.start - b.start);
  const open = sleeps.find((x) => x.end === null);

  // 2. Lleva un rato despierto (orientativo, nunca una orden)
  const last = [...sleeps].filter((x) => x.end !== null && x.end <= now).sort((a, b) => b.end - a.end)[0];
  if (!open && last && fam.birth) {
    const low = wakeWindowLow(monthsOld(fam.birth, now));
    const awake = now - last.end;
    if (awake >= (low - 15) * MIN && awake < (low + 30) * MIN)
      n += await send(ctx, all, 'cansancio', { title: 'Atentos a las señales de sueño', body: `${ctx.baby} lleva ${dur(awake)} despierto. Es solo una referencia: miren sus señales.`, tag: 'cansancio' }, { key: `ww:${last.id}` });
  }

  // 3. Se acerca la rutina de la noche
  const bed = toMin(fam.baseline?.bedtime);
  if (!open && Number.isFinite(bed) && m >= bed - 45 && m < bed - 15)
    n += await send(ctx, all, 'rutina', { title: 'Se acerca la rutina de la noche', body: 'Buen momento para empezar a bajar el ritmo, sin apuro.', tag: 'rutina', url: APP_URL + '#plan' }, { key: `rutina:${today}` });

  // 4. Turnos
  const dow = local(now).getUTCDay();
  for (const [p, sh] of ctx.docs) {
    if (!p.startsWith('shifts/') || !sh?.days?.includes(dow)) continue;
    const st = toMin(sh.from);
    if (Number.isFinite(st) && m >= st - 30 && m < st)
      n += await send(ctx, [sh.caregiver], 'relevo', { title: 'Tu turno empieza pronto', body: `A las ${sh.from}${sh.label ? ` · ${sh.label}` : ''}.`, tag: 'turno' }, { key: `turno:${p}:${today}`, ignoreQuiet: true });
  }

  // 5. Actividad del programa pendiente (18:00)
  const prog = ctx.docs.get('program/state');
  if (prog?.status === 'activo' && m >= 18 * 60 && m < 18 * 60 + 30 && !ctx.docs.get(`programDays/${prog.currentDay}`)?.done)
    n += await send(ctx, all, 'programa', { title: `Día ${prog.currentDay} del programa`, body: 'La actividad de hoy sigue pendiente. Si hoy no se pudo, no pasa nada.', tag: 'programa', url: APP_URL + '#plan' }, { key: `prog:${today}` });

  // 6. Vitaminas y remedios: a la hora y, si nadie lo marca, cada 15 min (hasta
  //    4 veces más). Los del mismo horario van en un solo aviso. Es un horario que
  //    eligió la familia, así que suena aunque sea horario de silencio.
  const dueByTime = new Map<string, any[]>();
  for (const [p, med] of ctx.docs) {
    if (!p.startsWith('meds/') || !med?.active || !Array.isArray(med.times)) continue;
    if (med.startDate && med.startDate > today) continue;
    if (med.endDate && med.endDate < today) continue;
    for (const t of med.times as string[]) {
      if (!Number.isFinite(toMin(t))) continue;
      if (ctx.docs.get(`medDoses/${today}__${med.id}__${t.replace(':', '')}`)?.given) continue;
      dueByTime.set(t, [...(dueByTime.get(t) || []), med]);
    }
  }
  for (const [t, ms] of dueByTime) {
    const tm = toMin(t);
    const k = Math.floor((m - tm) / 15);
    if (m < tm || k > 4) continue;
    const what = ms.map((x) => `${x.name} (${x.dose})`).join(' y ');
    const msg = k === 0
      ? { title: `💊 ${what}`, body: `Son las ${t}. Tocá para marcar que ya se dio.` }
      : { title: `¿Ya se dio ${ms.map((x) => x.name).join(' y ')}?`, body: `Todavía no está marcada la toma de las ${t}: ${what}.${k === 4 ? ' Es el último aviso.' : ''}` };
    n += await send(ctx, all, 'salud', { ...msg, tag: `med-${t}`, url: APP_URL + '#salud' }, { key: `med:${today}:${t}:${ms.map((x) => x.id).sort().join(',')}:${k}`, ignoreQuiet: true });
  }

  // 7. Consultas médicas: recordatorios elegidos (24 h, 2 h, 30 min antes)
  for (const [p, a] of ctx.docs) {
    if (!p.startsWith('appointments/') || a?.done || !a?.at) continue;
    for (const r of (a.remind || []) as number[]) {
      const t = a.at - r * MIN;
      if (now >= t && now < t + 10 * MIN) {
        const when = r >= 1440 ? `mañana a las ${hhmm(a.at)}` : `hoy a las ${hhmm(a.at)}`;
        n += await send(ctx, all, 'salud', { title: a.title || 'Consulta médica', body: `${when.charAt(0).toUpperCase() + when.slice(1)}${a.place ? ` · ${a.place}` : ''}${a.questions ? '. Tenés preguntas anotadas.' : ''}`, tag: `appt-${a.id}`, url: APP_URL + '#salud' }, { key: `appt:${a.id}:${r}`, ignoreQuiet: r <= 120 });
      }
    }
  }

  // 8. Comidas: qué toca hoy y si ya comió
  const fs = ctx.docs.get('feeding/settings');
  if (fs?.started) {
    const plan = ctx.docs.get(`mealPlan/${today}`);
    const pending = (plan?.items || []).filter((x: any) => !x.done);
    const lunch = toMin(fs.reminder || '12:30');
    if (Number.isFinite(lunch) && m >= lunch && m < lunch + 30) {
      const body = pending.length ? `Hoy toca: ${pending.map((x: any) => x.label).join(' · ')}. ¿Ya comió?` : '¿Ya comió hoy? Anotá qué probó y si le gustó.';
      n += await send(ctx, all, 'comidas', { title: `La comida de ${ctx.baby}`, body, tag: 'comida', url: APP_URL + '#comidas' }, { key: `food:${today}` });
    }
    if (pending.length && m >= 19 * 60 && m < 19 * 60 + 30)
      n += await send(ctx, all, 'comidas', { title: '¿Pudo comer lo de hoy?', body: `Quedó sin marcar: ${pending.map((x: any) => x.label).join(' · ')}. Si hoy no se pudo, no pasa nada.`, tag: 'comida', url: APP_URL + '#comidas' }, { key: `food2:${today}` });
  }

  return n;
}

async function onTick() {
  const now = Date.now();
  const { data } = await admin.from('push_subscriptions').select('family_id');
  const fams = [...new Set((data || []).map((r) => r.family_id as string))];
  let n = 0;
  for (const f of fams) {
    try {
      n += await tickFamily(f, now);
    } catch (e) {
      console.error('tick', f, e);
    }
  }
  // limpieza: registros de envío de más de 30 días
  await admin.from('push_log').delete().lt('sent_at', new Date(now - 30 * 24 * 60 * MIN).toISOString());
  return n;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return json({ error: 'json' }, 400);
  }

  if (body.type === 'test') {
    const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const { data, error } = await admin.auth.getUser(jwt);
    if (error || !data.user) return json({ error: 'auth' }, 401);
    const sent = await deliver(null, [data.user.id], { title: 'Nuestras noches', body: 'Las notificaciones funcionan en este dispositivo. 🌙', tag: 'prueba' });
    return json({ sent });
  }

  if (!SECRET || req.headers.get('x-notify-secret') !== SECRET) return json({ error: 'forbidden' }, 403);
  if (body.type === 'event') return json({ sent: await onEvent(body) });
  if (body.type === 'tick') return json({ sent: await onTick() });
  return json({ error: 'tipo desconocido' }, 400);
});
