import { useStore } from '../lib/store';
import { live, lastSleepEnd, openSleep, wakeWindowRange } from '../lib/sleep';
import { ageOf, dur, HOUR, MIN, minuteOfDay, todayKey, dayStart, DAY } from '../lib/time';
import { go, isNightTime } from '../App';
import { Icon } from './ui';

const toMin = (s: string) => {
  const m = /(\d{1,2}):(\d{2})/.exec(s);
  return m ? +m[1] * 60 + +m[2] : NaN;
};

export type NowItem = { icon: string; text: string; action?: { label: string; run: () => void } };

/** Avisos orientativos (nunca órdenes) calculados a partir de los registros. */
export function useReminderItems(now: number): NowItem[] {
  const s = useStore();
  const P = s.prefs;
  const quiet = isNightTime(P.quietFrom, P.quietTo, now);
  const out: NowItem[] = [];
  const L = live(s.events);
  const o = openSleep(L);
  if (P.notify.abierto) {
    for (const e of L.filter((x) => x.end === null)) {
      const lim = e.kind === 'nap' ? 3 * HOUR : e.kind === 'night' ? 15 * HOUR : e.kind === 'feed' ? 90 * MIN : e.kind === 'waking' ? 2 * HOUR : 6 * HOUR;
      if (now - e.start > lim)
        out.push({ icon: 'clock', text: `Hay un registro abierto hace ${dur(now - e.start)}. Si ya terminó, corregí la hora de fin.`, action: { label: 'Corregir', run: () => go('registro') } });
    }
  }
  if (!quiet && s.family) {
    const m = minuteOfDay(now);
    const last = lastSleepEnd(L);
    const [lo] = wakeWindowRange(ageOf(s.family.birth, now).months);
    if (P.notify.cansancio && !o && last && now - (last.end as number) > (lo - 15) * MIN && now - (last.end as number) < 5 * HOUR)
      out.push({ icon: 'eye', text: `Lleva ${dur(now - (last.end as number))} despierto: buen momento para observar señales de cansancio.` });
    const bed = toMin(s.family.baseline.bedtime);
    if (P.notify.rutina && !o && Number.isFinite(bed) && m >= bed - 45 && m < bed)
      out.push({ icon: 'moon', text: 'Se acerca la hora de empezar la rutina de la noche, sin apuro.', action: { label: 'Ver rutina', run: () => go('plan') } });
    if (P.notify.relevo) {
      const dow = new Date(dayStart(todayKey(now)) + DAY / 2).getUTCDay();
      for (const sh of s.shifts.filter((x) => x.days.includes(dow))) {
        const st = toMin(sh.from);
        if (m >= st - 30 && m < st) out.push({ icon: 'swap', text: `A las ${sh.from} empieza el turno de ${s.name(sh.caregiver)}.` });
      }
    }
    if (P.notify.programa && s.program?.status === 'activo' && !s.days[String(s.program.currentDay)]?.done && m >= 18 * 60)
      out.push({ icon: 'plan', text: `La tarea del día ${s.program.currentDay} sigue pendiente. Si hoy no se pudo, no pasa nada.`, action: { label: 'Ver', run: () => go('plan') } });
  }
  return out;
}

/** "Qué hacer ahora": lo más útil del momento, en una sola tarjeta */
export function NowCard({ now, extra }: { now: number; extra: NowItem[] }) {
  const items = [...extra, ...useReminderItems(now)].slice(0, 4);
  if (!items.length) return null;
  return (
    <section className="card mt-4 p-4" aria-live="polite">
      <p className="eyebrow mb-1">Qué hacer ahora</p>
      {items.map((x, i) => (
        <div key={i} className="flex items-center gap-3 border-b border-line py-2.5 last:border-0">
          <Icon name={x.icon} size={20} className="shrink-0 text-forest" />
          <span className="min-w-0 flex-1 text-sm">{x.text}</span>
          {x.action && (
            <button className="chip shrink-0 text-[13px]" onClick={x.action.run}>
              {x.action.label}
            </button>
          )}
        </div>
      ))}
    </section>
  );
}
