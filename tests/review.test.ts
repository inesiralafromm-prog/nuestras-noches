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
