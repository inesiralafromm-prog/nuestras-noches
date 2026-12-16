import { useState } from 'react';
import { useStore } from '../lib/store';
import { useActions } from '../lib/actions';
import { dayStats, lastSleepEnd, live, median, nightStats, observedWakeWindows, wakeWindowRange } from '../lib/sleep';
import { ageOf, addDays, clock, dur, hhmm, longDate, minuteOfDay, todayKey } from '../lib/time';
import { insights } from '../lib/insights';
import { PROGRAM } from '../content/program';
import { DayBar, HourScale } from '../components/Timeline';
import { EventEditor } from '../components/EventEditor';
import { Check, Icon, Section, useNow } from '../components/ui';
import { go } from '../App';
import type { SleepEvent } from '../lib/model';
import { asText } from '../lib/model';
import { NowCard, type NowItem } from '../components/Reminders';
import { useTodayDoses } from './Health';
import { reviewDue, useReviews } from './Review';
import { useCol } from '../lib/useCol';
import { toast } from '../components/ui';
import type { Appointment } from '../lib/health';
import type { DayPlan } from '../lib/food';

const SIGNS = ['Mirada perdida o desvía la vista', 'Se frota los ojos u orejas', 'Baja el ritmo o pierde interés en jugar', 'Más sensible o irritable', 'Bostezos (suelen aparecer tarde)'];

export function Today({ night, onQuick }: { night: boolean; onQuick: () => void }) {
  const s = useStore();
  const a = useActions();
  const now = useNow(30_000);
  const [sel, setSel] = useState<SleepEvent | null>(null);
  const fam = s.family!;
  const me = s.me ? fam.members[s.me] : undefined;
  const age = ageOf(fam.birth, now);
  const today = todayKey(now);
  const st = dayStats(s.events, today, now);
  const last = nightStats(s.events, addDays(today, -1), now);
  const o = a.openSleep;
  const w = a.openWaking;
  const lastEnd = lastSleepEnd(s.events);
  const lastNap = live(s.events)
    .filter((e) => e.kind === 'nap' && e.end !== null)
    .sort((x, y) => y.start - x.start)[0];
  const lastWk = live(s.events)
    .filter((e) => e.kind === 'waking')
    .sort((x, y) => y.start - x.start)[0];
  const lastWake =
    lastWk && (!lastEnd || lastWk.start > (lastEnd.end as number))
      ? { at: lastWk.start, mood: asText(lastWk.mood, ', ') }
      : lastEnd
        ? { at: lastEnd.end as number, mood: asText(lastEnd.mood, ', ') }
        : null;
  const [lo, hi] = wakeWindowRange(age.months);
  const observed = observedWakeWindows(s.events, now);
  const obsMed = observed.length >= 5 ? median(observed) : NaN;
  const h = minuteOfDay(now) / 60;
  const greet = h < 6 ? 'Buenas noches' : h < 12 ? 'Buen día' : h < 20 ? 'Buenas tardes' : 'Buenas noches';
  const prog = s.program;
  const dayN = prog?.currentDay || 1;
  const pday = PROGRAM.find((d) => d.day === dayN);
  const dprog = s.days[String(dayN)];
  const ins = insights(s.events, now).slice(0, 3);
  const babyName = fam.babyName && fam.babyName !== 'el bebé' ? fam.babyName : 'el bebé';

  // estado principal
  let state: { title: string; since: number | null; tone: string } = { title: 'Sin registros todavía', since: null, tone: 'bg-card' };
  if (o && w) state = { title: 'Se despertó', since: w.start, tone: 'bg-sand' };
  else if (o) state = { title: o.kind === 'nap' ? 'Está durmiendo la siesta' : 'Está durmiendo', since: o.start, tone: 'bg-lav' };
  else if (lastEnd) state = { title: 'Está despierto', since: lastEnd.end as number, tone: 'bg-sage-soft' };

  const awakeFor = !o && lastEnd ? now - (lastEnd.end as number) : null;

  return (
    <div>
      <header className="flex items-start justify-between pt-3">
        <div>
          <p className="text-sm text-muted">{longDate(now)}</p>
          <h1 className="mt-1 font-serif text-[38px] leading-[1.05] text-forest">
            {greet}
            {me ? `, ${me.nickname}` : ''}
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            {babyName === 'el bebé' ? 'Tiene' : `${babyName} tiene`} {age.text}
            {prog?.status === 'activo' ? ` · Día ${dayN} del programa` : prog?.status === 'pausado' ? ' · Programa en pausa' : prog?.status === 'completo' ? ' · Programa completado' : ''}
          </p>
        </div>
        <div className="flex gap-1">
          <button className="grid h-11 w-11 place-items-center rounded-full text-forest" onClick={() => go('noche')} aria-label="Asistente nocturno">
            <Icon name="moon" />
          </button>
          <button className="grid h-11 w-11 place-items-center rounded-full text-forest" onClick={() => go('ajustes')} aria-label="Perfil familiar y ajustes">
            <Icon name="gear" />
          </button>
        </div>
      </header>

      <Now now={now} />

      {/* Tarjeta principal */}
      <section className={`mt-5 rounded-[28px] p-5 ${state.tone}`}>
        <p className="text-sm opacity-80">Ahora</p>
        <p className="mt-0.5 text-[26px] font-semibold leading-tight tracking-tight">{state.title}</p>
        {state.since !== null && (
          <p className="mt-1 text-lg tabular-nums">
            hace {dur(now - state.since)} <span className="text-sm opacity-80">· desde las {hhmm(state.since)}</span>
          </p>
        )}
        <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div>
            <p className="opacity-80">Último despertar</p>
            <p className="font-medium">{lastWake ? `${hhmm(lastWake.at)}${lastWake.mood ? ` · ${lastWake.mood.toLowerCase()}` : ''}` : '—'}</p>
          </div>
          <div>
            <p className="opacity-80">Última siesta</p>
            <p className="font-medium">{lastNap ? `${hhmm(lastNap.start)} · ${dur((lastNap.end as number) - lastNap.start)}` : '—'}</p>
          </div>
        </div>

        {awakeFor !== null && !night && (
          <div className="mt-4 rounded-2xl bg-card/70 p-3.5 text-sm">
            <p className="font-medium">Próxima ventana orientativa de descanso</p>
            <p className="mt-0.5">
              Entre las {clock(minuteOfDay(lastEnd!.end as number) + lo)} y las {clock(minuteOfDay(lastEnd!.end as number) + hi)}
              {!Number.isNaN(obsMed) && <> · en casa, la vigilia típica viene siendo de {dur(obsMed * 60_000)}</>}
            </p>
            <p className="mt-1 text-xs text-muted">Es una referencia amplia, no un horario. Lo que manda son sus señales.</p>
          </div>
        )}
        {awakeFor !== null && awakeFor > (lo - 20) * 60_000 && (
          <details className="mt-3 text-sm">
            <summary className="min-h-11 cursor-pointer py-2 font-medium">Señales de cansancio para observar</summary>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {SIGNS.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {/* Acciones rápidas */}
      <div className="scroll-x -mx-5 mt-4 flex gap-2 px-5 pb-1">
        {!o && <Quick icon="moon" label="Iniciar siesta" onClick={() => a.startSleep('nap')} primary />}
        {o?.kind === 'nap' && <Quick icon="stop" label="Finalizar siesta" onClick={() => a.finishSleep()} primary />}
        {!o && <Quick icon="moon" label="Iniciar noche" onClick={() => a.startSleep('night')} />}
        {o?.kind === 'night' && !w && <Quick icon="eye" label="Registrar despertar" onClick={() => a.waking()} primary />}
        {w && <Quick icon="moon" label="Volvió a dormirse" onClick={() => a.backToSleep()} primary />}
        {o?.kind === 'night' && <Quick icon="sun" label="Terminar la noche" onClick={() => a.finishSleep()} />}
        {!a.openFeed ? <Quick icon="drop" label="Registrar toma" onClick={() => a.startFeed()} /> : <Quick icon="drop" label={`Terminar toma · ${dur(now - a.openFeed.start)}`} onClick={() => a.finishFeed()} primary />}
        <Quick icon="note" label="Observación" onClick={onQuick} />
      </div>

      {/* Resumen del día */}
      <Section title="Hoy" action={<button className="text-sm font-medium text-forest" onClick={() => go('registro')}>Ver detalle</button>}>
        <div className="card p-4">
          <DayBar events={s.events} dayKey={today} now={now} onSelect={setSel} />
          <HourScale />
          <div className="mt-4 grid grid-cols-3 gap-y-4 text-center">
            <Stat label="Sueño total" value={st.logged ? dur(st.total) : '—'} />
            <Stat label="Diurno" value={st.logged ? dur(st.day) : '—'} />
            <Stat label="Siestas" value={String(st.naps)} />
            <Stat label="Despertares de la noche" value={last ? String(last.wakings) : '—'} />
            <Stat label="Tomas hoy" value={String(st.feeds)} />
            <Stat label="Tramo más largo" value={st.longest ? dur(st.longest) : '—'} />
          </div>
          {!st.logged && <p className="mt-3 text-center text-xs text-muted">Sin registros de sueño hoy: los totales aparecen cuando registren.</p>}
        </div>
      </Section>

      {last && (
        <Section title="Anoche">
          <div className="card grid grid-cols-2 gap-3 p-4 text-sm sm:grid-cols-4">
            <Mini label="Se durmió" value={hhmm(last.bedtime)} />
            <Mini label="Despertó" value={last.wake ? hhmm(last.wake) : 'en curso'} />
            <Mini label="Despertares" value={String(last.wakings)} />
            <Mini label="Tramo más largo" value={dur(last.longest)} />
          </div>
        </Section>
      )}

      {/* Tarea del día */}
      <Section title="Tarea del día">
        {prog?.status === 'activo' && pday ? (
          <div className="card p-5">
            <p className="eyebrow">
              Día {pday.day} · Etapa {pday.stage}
            </p>
            <p className="mt-1 text-lg font-semibold leading-snug">{pday.title}</p>
            <p className="mt-1 text-sm text-muted">{pday.goal}</p>
            <div className="mt-3">
              <Check checked={!!dprog?.done} onChange={() => s.setDay(dayN, { done: !dprog?.done })} label="Marcar como realizada" />
            </div>
            <button className="btn btn-soft mt-2 w-full" onClick={() => go('plan')}>
              Ver la explicación completa
            </button>
          </div>
        ) : (
          <div className="card p-5">
            <p className="font-semibold">{prog?.status === 'pausado' ? 'El programa está en pausa' : prog?.status === 'completo' ? 'Programa completado' : 'Cuando quieran, empiezan'}</p>
            <p className="mt-1 text-sm text-muted">
              {prog?.status === 'pausado'
                ? 'Pausar también es parte del proceso. Cuando se sientan listos, lo retoman desde Mi plan.'
                : prog?.status === 'completo'
                  ? 'Pueden repasar cualquier día o volver a empezar una etapa.'
                  : 'El programa de 21 días empieza con una semana de observación: registrar sin cambiar nada todavía.'}
            </p>
            <button className="btn btn-soft mt-3 w-full" onClick={() => go('plan')}>
              Ir a Mi plan
            </button>
          </div>
        )}
      </Section>

      {ins.length > 0 && (
        <Section title="Lo que muestran los registros" action={<button className="text-sm font-medium text-forest" onClick={() => go('evolucion')}>Evolución</button>}>
          <div className="space-y-3">
            {ins.map((i) => (
              <div key={i.id} className="card p-4">
                <p className="font-semibold">{i.title}</p>
                <p className="mt-1 text-sm">{i.text}</p>
                <p className="mt-2 text-xs text-muted">Basado en: {i.basis}</p>
              </div>
            ))}
          </div>
        </Section>
      )}

      <EventEditor open={!!sel} event={sel} onClose={() => setSel(null)} />
    </div>
  );
}

function Quick({ icon, label, onClick, primary }: { icon: string; label: string; onClick: () => void; primary?: boolean }) {
  return (
    <button onClick={onClick} className={`btn shrink-0 whitespace-nowrap ${primary ? 'btn-primary' : 'btn-ghost bg-card'}`}>
      <Icon name={icon} size={18} />
      {label}
    </button>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[17px] font-semibold tabular-nums">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}
function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted">{label}</p>
      <p className="font-semibold tabular-nums">{value}</p>
    </div>
  );
}

/** Cosas para hacer ahora, además de los avisos de sueño */
function Now({ now }: { now: number }) {
  const s = useStore();
  const doses = useTodayDoses();
  const reviews = useReviews();
  const plans = useCol<DayPlan & { id: string }>('mealPlan');
  const feeding = useCol<{ id: string; started?: boolean; reminder?: string }>('feeding');
  const appts = useCol<Appointment>('appointments');
  const a = useActions();
  const m = minuteOfDay(now);
  const out: NowItem[] = [];
  if (a.openWaking) out.push({ icon: 'moon', text: 'Se despertó. ¿Querés una guía para este momento?', action: { label: 'Abrir', run: () => go('noche') } });
  for (const d of doses) {
    const [h, mm] = d.time.split(':').map(Number);
    if (!d.dose?.given && m >= h * 60 + mm)
      out.push({
        icon: 'drop',
        text: `Falta dar ${d.med.name} (${d.med.dose}, ${d.time}).`,
        action: {
          label: 'Ya se dio',
          run: async () => {
            await s.put(`medDoses/${d.key}`, { given: true, at: Date.now(), by: s.me });
            toast(`${d.med.name}: dado ✓`);
          },
        },
      });
  }
  const fs = feeding.find((x) => x.id === 'settings');
  const it = plans.find((p) => p.id === todayKey(now))?.items[0];
  const [rh, rm] = (fs?.reminder || '12:30').split(':').map(Number);
  if (fs?.started && it && !it.done && m >= rh * 60 + rm) out.push({ icon: 'spoon', text: `¿Ya comió? Hoy toca ${it.label.toLowerCase()}.`, action: { label: 'Anotar', run: () => go('comidas') } });
  const soon = appts.filter((x) => !x.done && x.at > now && (todayKey(x.at) === todayKey(now) || todayKey(x.at) === addDays(todayKey(now), 1))).sort((x, y) => x.at - y.at)[0];
  if (soon) out.push({ icon: 'heart', text: `${soon.title}: ${dayKeyLabel(soon.at, now)} a las ${hhmm(soon.at)}.`, action: { label: 'Ver', run: () => go('salud') } });
  if (reviewDue(reviews, s.program?.startDate ?? (s.events.length ? todayKeyOf(Math.min(...s.events.map((e) => e.start))) : null), now))
    out.push({ icon: 'chart', text: 'Toca el repaso semanal: 3 pasos para decidir cómo seguir.', action: { label: 'Hacer', run: () => go('repaso') } });
  else {
    const r = reviews[0];
    if (r?.plan && r.decision !== 'pausar' && now - r.at < 7 * 86_400_000)
      out.push({ icon: 'plan', text: `${r.chosen === 'desafio' ? '🌱 Su desafío' : 'Esta semana intentan'}: ${r.plan.title.toLowerCase()}.`, action: { label: 'Ver', run: () => go('repaso') } });
  }
  return <NowCard now={now} extra={out} />;
}
const todayKeyOf = (t: number) => todayKey(t);
const dayKeyLabel = (t: number, now: number) => (todayKey(t) === todayKey(now) ? 'hoy' : 'mañana');
