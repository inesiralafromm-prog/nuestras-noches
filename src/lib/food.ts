// Alimentación complementaria: registro de lo que va probando, resumen por
// alimento y un plan semanal sugerido. Reglas simples y explicadas, sin
// forzar: el plan es una propuesta que la familia puede cambiar.
import type { Food, Recipe } from '../content/foods';
import { addDays } from './time';

export type Verdict = 'le gustó' | 'más o menos' | 'no le gustó';
export type Reaction = 'ninguna' | 'leve' | 'consultar';
export const VERDICTS: Verdict[] = ['le gustó', 'más o menos', 'no le gustó'];
export const REACTIONS: { v: Reaction; label: string }[] = [
  { v: 'ninguna', label: 'Ninguna reacción' },
  { v: 'leve', label: 'Algo leve (ronchitas, cola paspada…)' },
  { v: 'consultar', label: 'Reacción para consultar' },
];

export type FoodTry = { id: string; foodId: string; at: number; verdict: Verdict; reaction: Reaction; notes?: string; by: string };

export type FoodState = 'sin probar' | 'le gustó' | 'más o menos' | 'no le gustó' | 'reacción';
export type FoodSummary = { tries: number; firstAt: number; lastAt: number; last: Verdict; liked: number; state: FoodState };

export function summarize(tries: FoodTry[]): Record<string, FoodSummary> {
  const out: Record<string, FoodSummary> = {};
  for (const t of [...tries].sort((a, b) => a.at - b.at)) {
    const s = out[t.foodId] || { tries: 0, firstAt: t.at, lastAt: t.at, last: t.verdict, liked: 0, state: 'sin probar' as FoodState };
    s.tries++;
    s.lastAt = t.at;
    s.last = t.verdict;
    if (t.verdict === 'le gustó') s.liked++;
    s.state = t.reaction !== 'ninguna' ? 'reacción' : s.state === 'reacción' ? 'reacción' : t.verdict;
    out[t.foodId] = s;
  }
  return out;
}

export type PlanItem = { slot: 'almuerzo' | 'cena'; label: string; foodIds: string[]; newFood?: string; recipeId?: string; done?: boolean; verdict?: Verdict; tryIds?: string[]; eventId?: string; mealId?: string };
export type DayPlan = { date: string; items: PlanItem[]; createdAt: number; why: string[] };

// Rotación de grupos: cada día un grupo distinto, empezando por los que
// aportan hierro. Dentro de cada grupo se respeta el orden de la lista.
const GROUP_ORDER = ['carnes', 'verduras', 'frutas', 'cereales', 'legumbres', 'huevo', 'pescados', 'lacteos', 'frutos secos y semillas', 'grasas'];

/** Variantes de otro alimento: no se proponen como 'nuevo' por separado. */
const SAME_AS: Record<string, string> = { 'carne-picada': 'carne-vacuna' };

/** Próximos alimentos nuevos sugeridos, en orden (intercalando grupos). */
export function nextNewFoods(foods: Food[], sum: Record<string, FoodSummary>, months: number): Food[] {
  const rank = new Map<string, number>();
  const seen: Record<string, number> = {};
  for (const f of foods) rank.set(f.id, (seen[f.group] = (seen[f.group] ?? -1) + 1));
  const g = (f: Food) => (GROUP_ORDER.indexOf(f.group) + GROUP_ORDER.length) % GROUP_ORDER.length;
  const score = (f: Food) => rank.get(f.id)! * GROUP_ORDER.length + g(f);
  return foods.filter((f) => f.group !== 'grasas' && !SAME_AS[f.id] && !sum[f.id] && f.fromMonths <= Math.max(6, months)).sort((a, b) => score(a) - score(b));
}

/**
 * Plan de N días a partir de `start`:
 *  - un alimento nuevo por día (los que no son alérgenos pueden ser seguidos);
 *  - un alérgeno nuevo por vez, con `allergenGap` días entre alérgenos nuevos;
 *  - acompañado de alimentos que ya probó (priorizando los que le gustaron y los ricos en hierro);
 *  - los rechazados se vuelven a ofrecer de vez en cuando, sin forzar.
 */
export function buildPlan(opts: {
  foods: Food[];
  recipes: Recipe[];
  sum: Record<string, FoodSummary>;
  months: number;
  start: string;
  days: number;
  allergenGap: number;
  meals: 1 | 2;
  exclude?: string[]; // alimentos que no hay en casa: no se proponen
  have?: Set<string>; // si está, solo se usa lo que hay en casa
}): DayPlan[] {
  const { sum, months, start, days, allergenGap, meals } = opts;
  const foods = opts.foods.filter((f) => !opts.exclude?.includes(f.id) && (!opts.have || opts.have.has(f.id) || opts.have.has(SAME_AS[f.id] || '')));
  const byId = new Map(foods.map((f) => [f.id, f]));
  const queue = nextNewFoods(foods, sum, months);
  const known = foods.filter((f) => f.group !== 'grasas' && sum[f.id] && sum[f.id].state !== 'reacción');
  const liked = known.filter((f) => sum[f.id].state === 'le gustó');
  const retry = known.filter((f) => sum[f.id].state === 'no le gustó' || sum[f.id].state === 'más o menos');
  const ironKnown = known.filter((f) => f.iron);
  const plan: DayPlan[] = [];
  let lastAllergen = -99;
  const introduced: Food[] = [];
  const pick = <T,>(xs: T[], i: number) => (xs.length ? xs[i % xs.length] : undefined);

  for (let d = 0; d < days; d++) {
    const date = addDays(start, d);
    const why: string[] = [];
    // alimento nuevo del día
    let idx = queue.findIndex((f) => !f.allergen || d - lastAllergen >= allergenGap);
    let nf: Food | undefined;
    if (idx >= 0) {
      nf = queue.splice(idx, 1)[0];
      if (nf.allergen) {
        lastAllergen = d;
        why.push(`${nf.name} es un alérgeno (${nf.allergen}): ofrecelo temprano en el día y sin otro alimento nuevo, para poder observar.`);
      }
      if (nf.iron) why.push(`${nf.name} aporta hierro.`);
    }
    // acompañantes ya conocidos (incluye lo que se introdujo en días anteriores del plan)
    const pool = [...liked, ...introduced.filter((f) => !f.allergen)];
    const iron = pick([...ironKnown, ...introduced.filter((f) => f.iron && !f.allergen)].filter((f) => f.group !== nf?.group && !SAME_AS[f.id]), d);
    const side = pick(pool.filter((f) => f.id !== iron?.id && f.id !== nf?.id && f.group !== nf?.group && f.group !== iron?.group), d);
    const again = d % 3 === 2 && !nf?.allergen ? pick(retry, d) : undefined;
    if (again) why.push(`Volvemos a ofrecer ${again.name}: muchas veces aceptan un alimento después de probarlo varias veces.`);

    const ids = [nf?.id, iron?.id, side?.id, again?.id].filter((x, i, a): x is string => !!x && a.indexOf(x) === i);
    const name = (id: string) => byId.get(id)!.name;
    const items: PlanItem[] = [];
    if (ids.length)
      items.push({
        slot: 'almuerzo',
        newFood: nf?.id,
        foodIds: ids,
        label: nf ? `${nf.name} (nuevo)${ids.length > 1 ? ' con ' + ids.filter((x) => x !== nf!.id).map((x) => name(x).toLowerCase()).join(' y ') : ''}` : ids.map(name).join(' y '),
      });
    if (meals === 2) {
      const dinner = [pick(liked, d + 1)?.id, pick([...ironKnown, ...introduced.filter((f) => f.iron && !f.allergen)], d + 1)?.id].filter((x, i, a): x is string => !!x && a.indexOf(x) === i);
      if (dinner.length) items.push({ slot: 'cena', foodIds: dinner, label: dinner.map(name).join(' + ') });
    }
    if (nf) introduced.push(nf);
    plan.push({ date, items, createdAt: Date.now(), why });
  }
  return plan;
}

/** Recetas que se pueden hacer con lo que ya probó (como mucho 1 alimento nuevo) */
export function recipesFor(recipes: Recipe[], sum: Record<string, FoodSummary>, months: number, skip: Set<string> = new Set()): { r: Recipe; missing: string[] }[] {
  return recipes
    .filter((r) => r.fromMonths <= Math.max(6, months))
    .map((r) => ({ r, missing: r.foods.filter((f) => !sum[f] && !skip.has(f)) }))
    .sort((a, b) => a.missing.length - b.missing.length);
}

/** Alimentos de un plan que no están en casa (para la lista de compras). */
export function missingFor(plan: DayPlan[], have: Record<string, boolean>): string[] {
  const out: string[] = [];
  for (const d of plan) for (const it of d.items) for (const id of it.foodIds) if (!have[id] && !out.includes(id)) out.push(id);
  return out;
}
/** Alimentos nuevos de un plan, en orden. */
export const newFoodsOf = (plan: DayPlan[]) => plan.map((d) => d.items[0]?.newFood).filter((x): x is string => !!x);

// --- Registro de comidas (qué comió, a qué hora y en qué comida) -------------
export type MealType = 'desayuno' | 'almuerzo' | 'merienda' | 'cena' | 'colación';
export const MEAL_TYPES: { v: MealType; label: string; icon: string }[] = [
  { v: 'desayuno', label: 'Desayuno', icon: '🌅' },
  { v: 'almuerzo', label: 'Almuerzo', icon: '☀️' },
  { v: 'merienda', label: 'Merienda', icon: '🍪' },
  { v: 'cena', label: 'Cena', icon: '🌙' },
  { v: 'colación', label: 'Colación', icon: '🍎' },
];
export type MealLog = { id: string; at: number; meal: MealType; foodIds: string[]; other?: string; verdict?: Verdict; notes?: string; tryIds: string[]; eventId?: string; by: string };

/** Comida más probable según la hora (minutos desde medianoche). */
export function mealFor(min: number): MealType {
  if (min >= 5 * 60 && min < 10 * 60 + 30) return 'desayuno';
  if (min >= 10 * 60 + 30 && min < 14 * 60 + 30) return 'almuerzo';
  if (min >= 14 * 60 + 30 && min < 18 * 60 + 30) return 'merienda';
  if (min >= 18 * 60 + 30 && min < 22 * 60) return 'cena';
  return 'colación';
}
