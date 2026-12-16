import { describe, expect, it } from 'vitest';
import { buildPlan, summarize, type FoodTry } from '../src/lib/food';

const F = (id: string, group: string, extra: any = {}) => ({ id, name: id, group, fromMonths: 6, prepare: '', ...extra });
const foods: any[] = [
  F('zapallo', 'verduras'),
  F('carne', 'carnes', { iron: true }),
  F('huevo', 'huevo', { allergen: 'huevo', iron: true }),
  F('mani', 'frutos secos y semillas', { allergen: 'maní' }),
  F('banana', 'frutas'),
  F('zanahoria', 'verduras'),
  F('lentejas', 'legumbres', { iron: true }),
];
const t = (foodId: string, verdict: any, at: number, reaction: any = 'ninguna'): FoodTry => ({ id: foodId + at, foodId, verdict, reaction, at, by: 'a' });

describe('comidas', () => {
  it('resume el último veredicto y marca reacciones', () => {
    const s = summarize([t('zapallo', 'no le gustó', 1), t('zapallo', 'le gustó', 2), t('banana', 'le gustó', 3, 'leve')]);
    expect(s.zapallo.tries).toBe(2);
    expect(s.zapallo.state).toBe('le gustó');
    expect(s.banana.state).toBe('reacción');
  });
  it('plan: un nuevo por día, alérgenos espaciados, prioriza hierro', () => {
    const plan = buildPlan({ foods, recipes: [], sum: summarize([t('zapallo', 'le gustó', 1)]), months: 6, start: '2026-12-16', days: 6, allergenGap: 3, meals: 1 });
    const news = plan.map((d) => d.items[0]?.newFood);
    expect(news[0]).toBe('carne'); // hierro y sin alérgeno primero
    expect(new Set(news.filter(Boolean)).size).toBe(news.filter(Boolean).length);
    const allergenDays = news.map((n, i) => (n && foods.find((f) => f.id === n).allergen ? i : -1)).filter((i) => i >= 0);
    for (let i = 1; i < allergenDays.length; i++) expect(allergenDays[i] - allergenDays[i - 1]).toBeGreaterThanOrEqual(3);
    expect(news).not.toContain('zapallo');
  });
});

import { buildPlan as bp2, newFoodsOf } from '../src/lib/food';
import { FOODS as F2, RECIPES as R2 } from '../src/content/foods';
describe('plan con lo que hay en casa', () => {
  it('solo usa alimentos marcados', () => {
    const have = new Set(['zapallo', 'banana']);
    const ps = bp2({ foods: F2, recipes: R2, sum: {}, months: 6, start: '2026-12-17', days: 7, allergenGap: 3, meals: 1, have });
    for (const d of ps) for (const it of d.items) for (const id of it.foodIds) expect(have.has(id)).toBe(true);
    expect(newFoodsOf(ps).length).toBeLessThanOrEqual(2);
  });
});
