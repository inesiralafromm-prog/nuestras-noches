// Cálculos de sueño. Funciones puras: todo sale de timestamps persistidos,
// nunca de contadores en pantalla.
import type { SleepEvent } from './model';
import { asList } from './model';
import { addDays, dayKey, dayStart, DAY, HOUR, MIN, minuteOfDay } from './time';

export const live = (evs: SleepEvent[]) => evs.filter((e) => !e.deleted);
export const endOf = (e: SleepEvent, now: number) => e.end ?? now;

/** Parte de [a,b] que cae dentro de [lo,hi] */
export function overlap(a: number, b: number, lo: number, hi: number): number {
  return Math.max(0, Math.min(b, hi) - Math.max(a, lo));
}

/** Evento de sueño abierto (siesta o noche en curso), si hay */
export function openSleep(evs: SleepEvent[]): SleepEvent | undefined {
  return live(evs)
    .filter((e) => (e.kind === 'nap' || e.kind === 'night') && e.end === null)
    .sort((a, b) => b.start - a.start)[0];
}

/** Despertar abierto dentro de una noche */
export function openWaking(evs: SleepEvent[]): SleepEvent | undefined {
  return live(evs).filter((e) => e.kind === 'waking' && e.end === null).sort((a, b) => b.start - a.start)[0];
}

/** Lista de eventos de sueño (siesta/noche) que se superponen con [start,end] */
export function sleepConflicts(evs: SleepEvent[], start: number, end: number | null, ignoreId?: string, now = Date.now()) {
  const e2 = end ?? Number.POSITIVE_INFINITY;
  return live(evs).filter(
    (e) =>
      (e.kind === 'nap' || e.kind === 'night') &&
      e.id !== ignoreId &&
      e.start < e2 &&
      start < (e.end ?? Math.max(now, e.start + MIN)),
  );
}

export type ValidationError = string | null;

export function validateEvent(ev: Pick<SleepEvent, 'kind' | 'start' | 'end'>, all: SleepEvent[], ignoreId?: string, now = Date.now()): ValidationError {
  if (!Number.isFinite(ev.start)) return 'Falta la hora de inicio.';
  if (ev.end !== null && !Number.isFinite(ev.end)) return 'La hora de fin no es válida.';
  if (ev.start > now + 5 * MIN) return 'El inicio no puede estar en el futuro.';
  if (ev.end !== null && ev.end > now + 5 * MIN) return 'El fin no puede estar en el futuro.';
  if (ev.end !== null && ev.end <= ev.start) return 'El fin tiene que ser posterior al inicio.';
  if (ev.end !== null && ev.end - ev.start > 16 * HOUR) return 'La duración supera 16 horas: revisá las horas.';
  if (ev.kind === 'nap' || ev.kind === 'night') {
    const c = sleepConflicts(all, ev.start, ev.end, ignoreId, now);
    if (c.length) return 'Se superpone con otro sueño registrado. Corregí las horas o editá el otro registro.';
  }
  return null;
}

/** Despertares (con su duración) que ocurren dentro de una noche */
export function wakingsIn(night: SleepEvent, evs: SleepEvent[], now: number) {
  const ne = endOf(night, now);
  return live(evs)
    .filter((e) => e.kind === 'waking' && e.start >= night.start && e.start <= ne)
    .sort((a, b) => a.start - b.start);
}

/** Tiempo despierto dentro de [lo,hi] según despertares registrados con fin.
 *  Un despertar sin hora de fin cuenta como despertar pero no resta tiempo:
 *  no inventamos datos. */
function awakeWithin(evs: SleepEvent[], lo: number, hi: number, now: number) {
  return live(evs)
    .filter((e) => e.kind === 'waking' && e.end !== null)
    .reduce((s, e) => s + overlap(e.start, endOf(e, now), lo, hi), 0);
}

export type DayStats = {
  key: string;
  logged: boolean; // hay algún registro de sueño que toca el día
  complete: boolean; // registro de la madrugada y de algún sueño que empieza ese día
  total: number;
  day: number; // siestas
  night: number; // sueño nocturno dentro del día calendario
  naps: number;
  napDurations: number[];
  wakings: number; // despertares de la noche que terminó esta mañana
  feeds: number;
  longest: number; // tramo de sueño continuo más largo que toca el día
};

/** Tramos de sueño continuo: cada noche se corta en los despertares. */
export function stretches(evs: SleepEvent[], now: number): { start: number; end: number; kind: 'nap' | 'night' }[] {
  const out: { start: number; end: number; kind: 'nap' | 'night' }[] = [];
  for (const e of live(evs)) {
    if (e.kind === 'nap') out.push({ start: e.start, end: endOf(e, now), kind: 'nap' });
    if (e.kind === 'night') {
      let cur = e.start;
      for (const w of wakingsIn(e, evs, now)) {
        if (w.start > cur) out.push({ start: cur, end: w.start, kind: 'night' });
        cur = Math.max(cur, w.end ?? w.start);
      }
      const ne = endOf(e, now);
      if (ne > cur) out.push({ start: cur, end: ne, kind: 'night' });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

export function dayStats(evs: SleepEvent[], key: string, now = Date.now()): DayStats {
  const lo = dayStart(key);
  const hi = Math.min(lo + DAY, Math.max(now, lo));
  const L = live(evs);
  let day = 0;
  let night = 0;
  let naps = 0;
  const napDurations: number[] = [];
  let logged = false;
  for (const e of L) {
    if (e.kind !== 'nap' && e.kind !== 'night') continue;
    const o = overlap(e.start, endOf(e, now), lo, lo + DAY);
    if (o > 0 || (e.start >= lo && e.start < lo + DAY)) logged = true;
    if (e.kind === 'nap') {
      day += o;
      if (e.start >= lo && e.start < lo + DAY) {
        naps++;
        if (e.end !== null) napDurations.push(e.end - e.start);
      }
    } else night += o;
  }
  // restar despertares con duración que caen dentro de noches de este día
  const nights = L.filter((e) => e.kind === 'night');
  let awake = 0;
  for (const n of nights) {
    const a = Math.max(n.start, lo);
    const b = Math.min(endOf(n, now), lo + DAY);
    if (b > a) awake += awakeWithin(L, a, b, now);
  }
  night = Math.max(0, night - awake);
  const lastNight = nightEndingOn(L, key, now);
  const wakings = lastNight ? wakingsIn(lastNight, L, now).length : 0;
  const feeds = L.filter((e) => e.kind === 'feed' && e.start >= lo && e.start < lo + DAY).length;
  const longest = stretches(L, now)
    .filter((s) => overlap(s.start, s.end, lo, lo + DAY) > 0)
    .reduce((m, s) => Math.max(m, s.end - s.start), 0);
  void hi;
  const startsToday = L.some((e) => (e.kind === 'nap' || e.kind === 'night') && e.start >= lo && e.start < lo + DAY);
  const complete = !!lastNight && startsToday;
  return { key, logged, complete, total: day + night, day, night, naps, napDurations, wakings, feeds, longest };
}

/** La noche que terminó (o termina) la mañana del día `key` */
export function nightEndingOn(evs: SleepEvent[], key: string, now = Date.now()): SleepEvent | undefined {
  const lo = dayStart(key);
  return live(evs)
    .filter((e) => e.kind === 'night' && e.start < lo + 14 * HOUR && endOf(e, now) > lo)
    .sort((a, b) => b.start - a.start)[0];
}

/** La noche que empezó la tarde/noche del día `key` (entre 15:00 y 06:00 del día siguiente) */
export function nightStartingOn(evs: SleepEvent[], key: string): SleepEvent | undefined {
  const lo = dayStart(key);
  return live(evs)
    .filter((e) => e.kind === 'night' && e.start >= lo + 15 * HOUR && e.start < lo + DAY + 6 * HOUR)
    .sort((a, b) => a.start - b.start)[0];
}

export type NightStats = {
  key: string; // día en que empezó la noche
  bedtime: number;
  wake: number | null;
  duration: number; // sueño neto
  wakings: number;
  feeds: number;
  longest: number;
};

export function nightStats(evs: SleepEvent[], key: string, now = Date.now()): NightStats | null {
  const n = nightStartingOn(evs, key);
  if (!n) return null;
  const ne = endOf(n, now);
  const L = live(evs);
  const ws = wakingsIn(n, L, now);
  const awake = awakeWithin(L, n.start, ne, now);
  const longest = stretches(L, now)
    .filter((s) => s.kind === 'night' && s.start >= n.start && s.end <= ne)
    .reduce((m, s) => Math.max(m, s.end - s.start), 0);
  const feeds = L.filter((e) => e.kind === 'feed' && e.start >= n.start && e.start <= ne).length;
  return { key, bedtime: n.start, wake: n.end, duration: Math.max(0, ne - n.start - awake), wakings: ws.length, feeds, longest };
}

/** Último evento de sueño terminado (para calcular cuánto lleva despierto) */
export function lastSleepEnd(evs: SleepEvent[]): SleepEvent | undefined {
  return live(evs)
    .filter((e) => (e.kind === 'nap' || e.kind === 'night') && e.end !== null)
    .sort((a, b) => (b.end as number) - (a.end as number))[0];
}

/** Ventanas de vigilia orientativas por edad (en minutos). Son rangos amplios
 *  de referencia (material del curso y literatura de divulgación); la evidencia
 *  científica sobre "ventanas" exactas es limitada. */
export function wakeWindowRange(months: number): [number, number] {
  if (months < 4) return [60, 120];
  if (months < 5) return [90, 120];
  if (months < 7) return [120, 150];
  if (months < 9) return [120, 180];
  if (months < 13) return [150, 210];
  if (months < 18) return [180, 300];
  return [240, 360];
}

/** Ventanas de vigilia reales de la familia en los últimos días (mediana) */
export function observedWakeWindows(evs: SleepEvent[], now = Date.now(), days = 7): number[] {
  const S = live(evs)
    .filter((e) => (e.kind === 'nap' || e.kind === 'night') && e.end !== null && e.start > now - days * DAY)
    .sort((a, b) => a.start - b.start);
  const out: number[] = [];
  for (let i = 1; i < S.length; i++) {
    const gap = S[i].start - (S[i - 1].end as number);
    if (gap > 20 * MIN && gap < 6 * HOUR) out.push(gap / MIN);
  }
  return out;
}

export const median = (xs: number[]) => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);

/** Media circular de horas (para promedios de hora de dormir alrededor de medianoche) */
export function meanClock(mins: number[]): number {
  if (!mins.length) return NaN;
  const a = mins.map((m) => (m / 1440) * 2 * Math.PI);
  const x = mean(a.map(Math.cos));
  const y = mean(a.map(Math.sin));
  let r = (Math.atan2(y, x) / (2 * Math.PI)) * 1440;
  if (r < 0) r += 1440;
  return r;
}

export type RangeStats = {
  daysWithData: number;
  daysComplete: number;
  days: number;
  avgTotal: number;
  avgDay: number;
  avgNight: number;
  avgWakings: number;
  avgLongest: number;
  avgNap: number;
  avgBedtime: number; // minuto del día
  avgWake: number;
  settle: Record<string, number>;
  caregivers: Record<string, number>;
  series: DayStats[];
  nights: (NightStats | null)[];
};

/** Estadísticas de los últimos `n` días completos (incluye hoy si includeToday) */
export function rangeStats(evs: SleepEvent[], n: number, now = Date.now(), includeToday = false): RangeStats {
  const today = dayKey(now);
  const end = includeToday ? today : addDays(today, -1);
  const keys = Array.from({ length: n }, (_, i) => addDays(end, -(n - 1 - i)));
  const series = keys.map((k) => dayStats(evs, k, now));
  const nights = keys.map((k) => nightStats(evs, k, now));
  const withData = series.filter((s) => s.logged);
  const complete = series.filter((s) => s.complete);
  const nightsDone = nights.filter((x): x is NightStats => !!x && x.wake !== null);
  const L = live(evs);
  const lo = dayStart(keys[0]);
  const hi = dayStart(end) + DAY;
  const inRange = L.filter((e) => e.start >= lo && e.start < hi);
  const settle: Record<string, number> = {};
  const caregivers: Record<string, number> = {};
  for (const e of inRange) {
    if (e.kind === 'nap' || e.kind === 'night' || e.kind === 'waking' || e.kind === 'settle') for (const m of asList(e.settle)) settle[m] = (settle[m] || 0) + 1;
    const c = e.caregiver || e.by;
    if (c && e.kind !== 'note') caregivers[c] = (caregivers[c] || 0) + 1;
  }
  const naps = withData.flatMap((s) => s.napDurations);
  return {
    days: n,
    daysWithData: withData.length,
    daysComplete: complete.length,
    avgTotal: mean(complete.map((s) => s.total)),
    avgDay: mean(complete.map((s) => s.day)),
    avgNight: mean(nightsDone.map((x) => x.duration)),
    avgWakings: mean(nightsDone.map((x) => x.wakings)),
    avgLongest: mean(nightsDone.map((x) => x.longest)),
    avgNap: mean(naps),
    avgBedtime: meanClock(nightsDone.map((x) => minuteOfDay(x.bedtime))),
    avgWake: meanClock(nightsDone.map((x) => minuteOfDay(x.wake as number))),
    settle,
    caregivers,
    series,
    nights,
  };
}

export { dayKey };
