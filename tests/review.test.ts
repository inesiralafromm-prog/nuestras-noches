import { describe, expect, it } from 'vitest';
import { suggest, type Week } from '../src/lib/review';

const W = (p: Partial<Week> = {}): Week => ({ daysWithData: 7, avgWakings: 3, avgLongest: 4 * 3600_000, avgTotal: 13 * 3600_000, breastShare: 0.9, assistance: 0.5, cries: 1, ...p }) as Week;

describe('repaso semanal', () => {
  it('pausa ante enfermedad o familia desbordada', () => {
    expect(suggest(W(), W(), { health: 'enfermo' }, 2).decision).toBe('pausar');
    expect(suggest(W(), W(), { family: 'desbordados' }, 2).decision).toBe('pausar');
  });
  it('pide más registros con pocos días', () => {
    expect(suggest(W({ daysWithData: 2 }), W(), { tolerance: 'calma' }, 1).decision).toBe('repetir');
  });
  it('vuelve un paso si hay mucha angustia', () => {
    expect(suggest(W(), W(), { tolerance: 'angustia' }, 2).decision).toBe('repetir');
  });
  it('repite si empeoran despertares y tramo largo', () => {
    expect(suggest(W({ avgWakings: 4, avgLongest: 3 * 3600_000 }), W(), { tolerance: 'calma', health: 'bien' }, 2).decision).toBe('repetir');
  });
  it('avanza si lo tolera con calma y está estable', () => {
    expect(suggest(W(), W(), { tolerance: 'calma', health: 'bien', family: 'bien' }, 1).decision).toBe('avanzar');
  });
});

import { options as reviewOptions } from '../src/lib/review';
describe('opciones del repaso', () => {
  const wk = (n: number) => ({ daysWithData: n } as any);
  it('sin desafío cuando está enfermo', () => {
    const sug = { decision: 'pausar' as const, title: 'P', reasons: [], next: [] };
    const o = reviewOptions(sug, { health: 'enfermo' }, wk(7), wk(7), 2, 10);
    expect(o.list).toHaveLength(1);
  });
  it('avanzar: a su ritmo + desafío sugerido', () => {
    const sug = { decision: 'avanzar' as const, title: 'Avanzar', reasons: [], next: ['x'] };
    const o = reviewOptions(sug, { health: 'bien', tolerance: 'calma', family: 'bien' } as any, wk(7), wk(7), 2, 10);
    expect(o.list.map((x) => x.key)).toEqual(['suave', 'desafio']);
    expect(o.recommended).toBe('desafio');
    expect(o.nextWeek.title).toMatch(/Consolidar/);
  });
});
