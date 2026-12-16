// Utilidades de fecha y hora en la zona America/Montevideo.
// Uruguay no aplica horario de verano desde 2015: UTC−03:00 fijo.
// Igual formateamos con Intl y la zona IANA, para que el texto siempre sea correcto.

export const TZ = 'America/Montevideo';
export const OFFSET_MIN = -180;
export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;

/** 'YYYY-MM-DD' del instante dado, en Montevideo. */
export function dayKey(ts: number): string {
  const d = new Date(ts + OFFSET_MIN * MIN);
  return d.toISOString().slice(0, 10);
}

/** Inicio (00:00 Montevideo) del día 'YYYY-MM-DD', como epoch ms. */
export function dayStart(key: string): number {
  return Date.parse(`${key}T00:00:00-03:00`);
}

export function addDays(key: string, n: number): string {
  return dayKey(dayStart(key) + n * DAY + 12 * HOUR);
}

export function todayKey(now = Date.now()): string {
  return dayKey(now);
}

/** 'YYYY-MM' (partición mensual de eventos) */
export function monthKey(ts: number): string {
  return dayKey(ts).slice(0, 7);
}

export function prevMonth(m: string): string {
  const [y, mo] = m.split('-').map(Number);
  return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`;
}

/** Minutos desde las 00:00 de Montevideo. */
export function minuteOfDay(ts: number): number {
  return Math.floor(((ts - dayStart(dayKey(ts))) / MIN));
}

const fTime = new Intl.DateTimeFormat('es-UY', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });
const fDate = new Intl.DateTimeFormat('es-UY', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' });
const fShort = new Intl.DateTimeFormat('es-UY', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' });
const fDM = new Intl.DateTimeFormat('es-UY', { timeZone: TZ, day: 'numeric', month: 'numeric' });

export const hhmm = (ts: number) => fTime.format(ts);
export const longDate = (ts: number) => cap(fDate.format(ts));
export const shortDate = (ts: number) => cap(fShort.format(ts).replace('.', ''));
export const dm = (ts: number) => fDM.format(ts);
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "1 h 25 min", "40 min", "3 h" */
export function dur(ms: number): string {
  const m = Math.max(0, Math.round(ms / MIN));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

/** "10,5 h" para promedios */
export function hours(ms: number, digits = 1): string {
  return (ms / HOUR).toFixed(digits).replace('.', ',') + ' h';
}

/** Minutos del día -> "HH:MM" (acepta valores > 1440 o negativos) */
export function clock(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** Valor para <input type="datetime-local"> en hora de Montevideo */
export function toLocalInput(ts: number): string {
  return new Date(ts + OFFSET_MIN * MIN).toISOString().slice(0, 16);
}

/** Lee un <input type="datetime-local"> como hora de Montevideo */
export function fromLocalInput(v: string): number {
  return Date.parse(`${v}:00-03:00`);
}

/** Edad exacta: meses + días, y semanas totales */
export function ageOf(birthKey: string, now = Date.now()): { months: number; days: number; weeks: number; text: string } {
  const [by, bm, bd] = birthKey.split('-').map(Number);
  const [ty, tm, td] = dayKey(now).split('-').map(Number);
  let months = (ty - by) * 12 + (tm - bm);
  let days = td - bd;
  if (days < 0) {
    months -= 1;
    const daysInPrev = new Date(Date.UTC(ty, tm - 1, 0)).getUTCDate();
    days += daysInPrev;
  }
  const weeks = Math.floor((dayStart(dayKey(now)) - dayStart(birthKey)) / (7 * DAY));
  const text = `${months} ${months === 1 ? 'mes' : 'meses'}${days ? ` y ${days} ${days === 1 ? 'día' : 'días'}` : ''}`;
  return { months, days, weeks, text };
}
