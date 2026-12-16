import { describe, expect, it } from 'vitest';
import type { SleepEvent, Kind } from '../src/lib/model';
import { dayStats, nightStats, rangeStats, stretches, validateEvent, meanClock, openSleep } from '../src/lib/sleep';
import { ageOf, dayKey, dayStart, dur, fromLocalInput, hhmm, minuteOfDay, toLocalInput, addDays, HOUR, MIN } from '../src/lib/time';
import { insights } from '../src/lib/insights';
import { PROGRAM, STAGES } from '../src/content/program';
import { ARTICLES, CATEGORIES } from '../src/content/articles';
import { ASSISTANT } from '../src/content/assistant';

const T = (s: string) => Date.parse(s + '-03:00'); // hora de Montevideo
let n = 0;
const ev = (kind: Kind, start: string, end: string | null, extra: Partial<SleepEvent> = {}): SleepEvent => ({
  id: 'e' + n++,
  kind,
  start: T(start),
  end: end === null ? null : T(end),
  by: 'u1',
  createdAt: 0,
  updatedAt: 0,
  updatedBy: 'u1',
  history: [],
  ...extra,
});

describe('zona horaria de Montevideo', () => {
  it('calcula el día local, no el UTC', () => {
    // 23:30 en Montevideo = 02:30 UTC del día siguiente
    expect(dayKey(T('2026-12-16T23:30:00'))).toBe('2026-12-16');
    expect(dayKey(T('2026-12-17T00:10:00'))).toBe('2026-12-17');
    expect(hhmm(T('2026-12-16T23:30:00'))).toBe('23:30');
    expect(minuteOfDay(T('2026-12-16T01:05:00'))).toBe(65);
  });
  it('ida y vuelta con datetime-local', () => {
    const t = T('2026-12-16T03:15:00');
    expect(toLocalInput(t)).toBe('2026-12-16T03:15');
    expect(fromLocalInput('2026-12-16T03:15')).toBe(t);
  });
  it('suma días sin errores de borde', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });
});

describe('edad', () => {
  it('a partir de la fecha de nacimiento', () => {
    const a = ageOf('2026-03-10', T('2026-08-30T10:00:00'));
    expect(a.months).toBe(5);
    expect(a.days).toBe(20);
    expect(ageOf('2026-03-10', T('2026-09-10T10:00:00')).text).toBe('6 meses');
  });
});

describe('duraciones', () => {
  it('formatea', () => {
    expect(dur(40 * MIN)).toBe('40 min');
    expect(dur(85 * MIN)).toBe('1 h 25 min');
    expect(dur(2 * HOUR)).toBe('2 h');
  });
});

describe('noches que cruzan la medianoche', () => {
  const night = ev('night', '2026-12-15T20:30:00', '2026-12-16T08:30:00');
  const w1 = ev('waking', '2026-12-16T01:00:00', '2026-12-16T01:30:00');
  const w2 = ev('waking', '2026-12-16T04:00:00', null); // sin fin: cuenta pero no resta
  const nap = ev('nap', '2026-12-16T12:00:00', '2026-12-16T12:40:00');
  const feed = ev('feed', '2026-12-16T01:05:00', '2026-12-16T01:20:00');
  const all = [night, w1, w2, nap, feed];
  const now = T('2026-12-16T20:00:00');

  it('reparte el sueño entre los dos días', () => {
    const d15 = dayStats(all, '2026-12-15', now);
    expect(d15.night).toBe(3.5 * HOUR); // 20:30 → 24:00
    const d16 = dayStats(all, '2026-12-16', now);
    // 00:00 → 08:30 = 8,5 h menos 30 min despierto
    expect(d16.night).toBe(8 * HOUR);
    expect(d16.day).toBe(40 * MIN);
    expect(d16.total).toBe(8 * HOUR + 40 * MIN);
    expect(d16.naps).toBe(1);
    expect(d16.wakings).toBe(2);
    expect(d16.feeds).toBe(1);
  });

  it('estadísticas de la noche y tramo más largo', () => {
    const ns = nightStats(all, '2026-12-15', now)!;
    expect(ns.wakings).toBe(2);
    expect(ns.duration).toBe(12 * HOUR - 30 * MIN);
    // tramos: 20:30–01:00 (4,5 h), 01:30–04:00 (2,5 h), 04:00–08:30 (4,5 h)
    expect(ns.longest).toBe(4.5 * HOUR);
    expect(stretches(all, now).filter((s) => s.kind === 'night').length).toBe(3);
  });

  it('un día sin registros no cuenta como cero sueño en los promedios', () => {
    const r = rangeStats(all, 7, T('2026-12-17T10:00:00'));
    expect(r.daysWithData).toBe(2);
    expect(r.series.filter((d) => !d.logged).length).toBe(5);
    expect(r.daysComplete).toBe(1); // solo el 16 tiene madrugada + sueño que empieza ese día
    expect(Number.isFinite(r.avgTotal)).toBe(true);
  });
});

describe('cronómetros desde timestamps', () => {
  it('un sueño abierto se mide contra "ahora", aunque la app se haya cerrado', () => {
    const open = ev('nap', '2026-12-16T14:00:00', null);
    expect(openSleep([open])?.id).toBe(open.id);
    const st = dayStats([open], '2026-12-16', T('2026-12-16T14:45:00'));
    expect(st.day).toBe(45 * MIN);
  });
});

describe('validación', () => {
  const now = T('2026-12-16T20:00:00');
  const nap = ev('nap', '2026-12-16T12:00:00', '2026-12-16T13:00:00');
  it('impide superposición de sueños', () => {
    expect(validateEvent({ kind: 'nap', start: T('2026-12-16T12:30:00'), end: T('2026-12-16T13:30:00') }, [nap], undefined, now)).toMatch(/superpone/);
    expect(validateEvent({ kind: 'nap', start: T('2026-12-16T13:00:00'), end: T('2026-12-16T13:30:00') }, [nap], undefined, now)).toBeNull();
  });
  it('permite editar el mismo registro', () => {
    expect(validateEvent({ kind: 'nap', start: T('2026-12-16T12:10:00'), end: T('2026-12-16T13:00:00') }, [nap], nap.id, now)).toBeNull();
  });
  it('un registro eliminado no bloquea', () => {
    expect(validateEvent({ kind: 'nap', start: T('2026-12-16T12:10:00'), end: T('2026-12-16T12:50:00') }, [{ ...nap, deleted: true }], undefined, now)).toBeNull();
  });
  it('rechaza fin antes del inicio y fechas futuras', () => {
    expect(validateEvent({ kind: 'feed', start: T('2026-12-16T12:00:00'), end: T('2026-12-16T11:00:00') }, [], undefined, now)).toMatch(/posterior/);
    expect(validateEvent({ kind: 'feed', start: T('2026-12-17T12:00:00'), end: null }, [], undefined, now)).toMatch(/futuro/);
  });
  it('los despertares pueden ocurrir dentro de una noche', () => {
    const night = ev('night', '2026-12-15T20:00:00', '2026-12-16T08:00:00');
    expect(validateEvent({ kind: 'waking', start: T('2026-12-16T02:00:00'), end: T('2026-12-16T02:20:00') }, [night], undefined, now)).toBeNull();
  });
});

describe('promedios de hora alrededor de la medianoche', () => {
  it('23:30 y 00:30 promedian 00:00, no 12:00', () => {
    const m = meanClock([23.5 * 60, 0.5 * 60]);
    expect(Math.round(m) % 1440).toBe(0);
  });
});

describe('recomendaciones', () => {
  it('no inventa con pocos datos', () => {
    expect(insights([ev('nap', '2026-12-16T12:00:00', '2026-12-16T12:30:00')], T('2026-12-16T20:00:00'))).toEqual([]);
  });
  it('explica en qué se basa', () => {
    const evs: SleepEvent[] = [];
    for (let i = 1; i <= 6; i++) {
      const d = addDays('2026-12-16', -i);
      evs.push(ev('nap', `${d}T12:00:00`, `${d}T12:40:00`));
    }
    const out = insights(evs, T('2026-12-16T20:00:00'));
    expect(out.length).toBeGreaterThan(0);
    for (const i of out) expect(i.basis.length).toBeGreaterThan(5);
  });
});

describe('contenido', () => {
  it('21 días completos en 3 etapas', () => {
    expect(STAGES.length).toBe(3);
    expect(PROGRAM.map((d) => d.day)).toEqual(Array.from({ length: 21 }, (_, i) => i + 1));
    for (const d of PROGRAM) {
      expect(d.steps.length).toBeGreaterThan(2);
      expect(d.checklist.length).toBeGreaterThan(1);
      expect(d.mama.length && d.papa.length && d.observe.length && d.avoid.length).toBeTruthy();
      for (const sl of d.articles || []) expect(ARTICLES.some((a) => a.slug === sl)).toBe(true);
    }
  });
  it('cada categoría tiene al menos un artículo y cada artículo fuentes', () => {
    for (const c of CATEGORIES) expect(ARTICLES.some((a) => a.category === c)).toBe(true);
    for (const a of ARTICLES) {
      expect(a.sources.length).toBeGreaterThan(0);
      for (const s of a.sources) expect(s.url === '' || s.url.startsWith('https://')).toBe(true);
    }
  });
  it('el asistente tiene las 7 opciones', () => {
    expect(ASSISTANT.length).toBe(7);
    expect(ASSISTANT[0].label).toBe('Se está moviendo, pero parece dormido');
  });
  it('no recomienda prácticas inseguras', () => {
    const txt = JSON.stringify([PROGRAM, ARTICLES, ASSISTANT]).toLowerCase();
    expect(txt).not.toMatch(/tabaquito/);
    expect(txt).not.toMatch(/dejar(lo)? llorar (solo|hasta)/);
    expect(txt).not.toMatch(/melatonina (en gotas|suplemento)/);
  });
});

void dayStart;

import { asList, asText } from '../src/lib/model';
describe('varias opciones por registro', () => {
  it('acepta registros viejos (texto) y nuevos (lista)', () => {
    expect(asList('Pecho')).toEqual(['Pecho']);
    expect(asList(['Pecho', 'Brazos'])).toEqual(['Pecho', 'Brazos']);
    expect(asList(undefined)).toEqual([]);
    expect(asList(null)).toEqual([]);
    expect(asText(['Pecho', 'Brazos'])).toBe('Pecho + Brazos');
  });
});
