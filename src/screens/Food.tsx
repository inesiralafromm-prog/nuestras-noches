import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import { useCol } from '../lib/useCol';
import { newId } from '../lib/backend';
import { FEEDING_GUIDES, FOODS, FOOD_SOURCES, INTRO_PLAN, RECIPES, type Food as FoodT, type Recipe } from '../content/foods';
import { emoji } from '../content/foodEmoji';
import { MEAL_TYPES, buildPlan, mealFor, missingFor, newFoodsOf, summarize, type DayPlan, type FoodTry, type MealLog, type MealType, type Verdict } from '../lib/food';
import { addDays, ageOf, dayStart, fromLocalInput, hhmm, minuteOfDay, shortDate, toLocalInput, todayKey } from '../lib/time';
import { Icon, Sheet, toast } from '../components/ui';

type Tab = 'hoy' | 'alimentos' | 'recetas' | 'compras';
type Settings = { id: string; started: boolean; startDate?: string; reminder: string; allergenGap: number };
type Pantry = { id: string; have: boolean };
type Shop = { id: string; text: string; foodId?: string; done: boolean; createdAt: number };
type PlanDoc = DayPlan & { id: string; choice?: 'casa' | 'desafio' };

const FOOD = new Map(FOODS.map((f) => [f.id, f]));
const DEFAULTS: Settings = { id: 'settings', started: false, reminder: '12:30', allergenGap: 3 };
const FACES: { v: Verdict; face: string; label: string }[] = [
  { v: 'le gustó', face: '😋', label: 'Le gustó' },
  { v: 'más o menos', face: '😐', label: 'Más o menos' },
  { v: 'no le gustó', face: '🙅', label: 'No quiso' },
];
const nm = (id: string) => FOOD.get(id)?.name ?? id;
const low = (id: string) => nm(id).toLowerCase();

function useFood() {
  const s = useStore();
  const tries = useCol<FoodTry>('foodTries', (a, b) => b.at - a.at);
  const pantryList = useCol<Pantry>('pantry');
  const shopping = useCol<Shop>('shopping', (a, b) => a.createdAt - b.createdAt);
  const plans = useCol<PlanDoc>('mealPlan', (a, b) => a.id.localeCompare(b.id));
  const feeding = useCol<Settings>('feeding');
  const settings = { ...DEFAULTS, ...(feeding.find((x) => x.id === 'settings') || {}) };
  const sum = useMemo(() => summarize(tries), [tries]);
  const pantry = useMemo(() => Object.fromEntries(pantryList.map((p) => [p.id, p.have])) as Record<string, boolean>, [pantryList]);
  const months = s.family?.birth ? ageOf(s.family.birth).months : 6;

  const meals = useCol<MealLog>('meals', (a, b) => a.at - b.at);

  /** Anota una comida: qué comió (alimentos de la lista y/o texto), cuándo y en qué comida */
  const log = async (foodIds: string[], verdict: Verdict | undefined, o: { at?: number; meal?: MealType; other?: string; notes?: string; replace?: MealLog } = {}) => {
    const at = o.at ?? Date.now();
    const meal = o.meal ?? mealFor(minuteOfDay(at));
    if (o.replace) await removeMeal(o.replace);
    const ids: string[] = [];
    for (const foodId of foodIds) {
      const id = newId();
      ids.push(id);
      await s.put(`foodTries/${id}`, { id, foodId, at, verdict: verdict || 'más o menos', reaction: 'ninguna', by: s.me, meal });
    }
    const label = MEAL_TYPES.find((m) => m.v === meal)!.label;
    const what = [...foodIds.map(nm), ...(o.other ? [o.other] : [])].join(', ');
    const ev = await s.saveEvent({ kind: 'solids', start: at, end: at, notes: `${label}: ${what}${verdict ? ` · ${verdict}` : ''}${o.notes ? ` · ${o.notes}` : ''}` });
    const mealId = o.replace?.id || newId();
    const doc: MealLog = { id: mealId, at, meal, foodIds, tryIds: ids, eventId: ev.id, by: s.me || '' };
    if (o.other) doc.other = o.other;
    if (verdict) doc.verdict = verdict;
    if (o.notes) doc.notes = o.notes;
    await s.put(`meals/${mealId}`, doc);
    return { ids, eventId: ev.id, mealId };
  };
  /** Borra una comida registrada (y lo que se anotó con ella) */
  const removeMeal = async (m: MealLog) => {
    for (const id of m.tryIds || []) await s.remove(`foodTries/${id}`);
    const ev = s.events.find((e) => e.id === m.eventId);
    if (ev) await s.deleteEvent(ev);
    await s.remove(`meals/${m.id}`);
  };
  const addToShopping = async (foodIds: string[]) => {
    const inList = new Set(shopping.filter((x) => !x.done && x.foodId).map((x) => x.foodId));
    const add = foodIds.filter((f) => !inList.has(f));
    for (const f of add) {
      const id = newId();
      await s.put(`shopping/${id}`, { id, text: nm(f), foodId: f, done: false, createdAt: Date.now() });
    }
    return add.length;
  };
  return { tries, sum, pantry, shopping, plans, settings, months, log, addToShopping, meals, removeMeal };
}
type Data = ReturnType<typeof useFood>;

export function Food() {
  const s = useStore();
  const [tab, setTab] = useState<Tab>(() => (sessionStorage.getItem('nn-food-tab') as Tab) || 'hoy');
  useEffect(() => {
    try {
      sessionStorage.setItem('nn-food-tab', tab);
    } catch {
      /* opcional */
    }
  }, [tab]);
  const data = useFood();
  const [food, setFood] = useState<FoodT | null>(null);
  const [opts, setOpts] = useState(false);
  const [guide, setGuide] = useState(false);

  if (!data.settings.started)
    return (
      <div>
        <h1 className="pt-4 font-serif text-[38px] leading-none text-forest">Comidas</h1>
        <div className="card mt-6 p-6 text-center">
          <p className="text-5xl">🥄</p>
          <p className="mt-3 text-xl font-semibold">Empezar con las comidas</p>
          <ul className="mx-auto mt-4 max-w-xs space-y-2 text-left">
            <li>🗓️ Un alimento nuevo por día</li>
            <li>😋 Tocás una carita para anotar si le gustó</li>
            <li>🤱 La teta sigue siendo la base</li>
          </ul>
          <button className="btn btn-primary mt-6 w-full" onClick={() => s.put('feeding/settings', { ...data.settings, started: true, startDate: todayKey() })}>
            Empezar
          </button>
          <button className="btn btn-ghost mt-2 w-full" onClick={() => setGuide(true)}>
            Leer la guía primero
          </button>
        </div>
        <GuideSheet open={guide} onClose={() => setGuide(false)} />
      </div>
    );

  return (
    <div>
      <header className="flex items-center justify-between pt-4">
        <h1 className="font-serif text-[38px] leading-none text-forest">Comidas</h1>
        <button className="grid h-11 w-11 place-items-center rounded-full text-forest" aria-label="Opciones de comidas" onClick={() => setOpts(true)}>
          <Icon name="gear" />
        </button>
      </header>
      <div className="mt-4 flex gap-1 rounded-full bg-sand p-1 text-[14px]">
        {(
          [
            ['hoy', 'Hoy'],
            ['alimentos', 'Alimentos'],
            ['recetas', 'Recetas'],
            ['compras', 'Compras'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} className={`min-h-10 flex-1 rounded-full ${tab === k ? 'bg-card font-semibold' : ''}`} onClick={() => setTab(k)}>
            {l}
            {k === 'compras' && data.shopping.some((x) => !x.done) ? ` · ${data.shopping.filter((x) => !x.done).length}` : ''}
          </button>
        ))}
      </div>
      {tab === 'hoy' && (
        <button className="btn btn-primary mt-5 w-full text-[17px]" onClick={openMeal}>
          🍽️ Anotar lo que comió
        </button>
      )}
      {tab === 'hoy' && <TodayFood data={data} onFood={setFood} onTab={setTab} />}
      {tab === 'alimentos' && <FoodGrid data={data} onFood={setFood} />}
      {tab === 'recetas' && <Recipes data={data} />}
      {tab === 'compras' && <Shopping data={data} />}
      <FoodSheet food={food} data={data} onClose={() => setFood(null)} />
      <Sheet open={opts} onClose={() => setOpts(false)} title="Opciones">
        <label className="flex items-center justify-between gap-3">
          <span>Aviso para preguntar si comió</span>
          <input type="time" className="field w-32" value={data.settings.reminder} onChange={(e) => s.put('feeding/settings', { ...data.settings, reminder: e.target.value })} />
        </label>
        <p className="mt-1 text-xs text-muted">Se prende o apaga en Ajustes → Notificaciones.</p>
        <button
          className="btn btn-soft mt-5 w-full"
          onClick={() => {
            setOpts(false);
            setGuide(true);
          }}
        >
          Guía y fuentes
        </button>
      </Sheet>
      <GuideSheet open={guide} onClose={() => setGuide(false)} />
    </div>
  );
}

// ---------------------------------------------------------------------------
function Faces({ onPick, small = false }: { onPick: (v: Verdict) => void; small?: boolean }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {FACES.map((f) => (
        <button key={f.v} className={`flex flex-col items-center justify-center rounded-2xl border border-line bg-card ${small ? 'min-h-[68px]' : 'min-h-[84px]'} active:scale-95`} onClick={() => onPick(f.v)}>
          <span className={small ? 'text-2xl' : 'text-3xl'}>{f.face}</span>
          <span className="mt-1 text-[13px] font-medium">{f.label}</span>
        </button>
      ))}
    </div>
  );
}

function TodayFood({ data, onFood, onTab }: { data: Data; onFood: (f: FoodT) => void; onTab: (t: Tab) => void }) {
  const s = useStore();
  const today = todayKey();
  const { plans, sum, settings, months, pantry } = data;
  const plan = plans.find((p) => p.id === today);
  const item = plan?.items[0];
  const nf = item?.newFood ? FOOD.get(item.newFood) : undefined;
  const [react, setReact] = useState(false);

  /** Rehace los días sin completar, salteando los alimentos indicados */
  const rebuildFrom = async (start: string, skip: string[] = []) => {
    const ps = buildPlan({ foods: FOODS, recipes: RECIPES, sum, months, start, days: 7, allergenGap: settings.allergenGap, meals: 1, exclude: skip });
    for (const p of ps) {
      const old = plans.find((x) => x.id === p.date);
      if (old?.items.some((i) => i.done)) continue;
      await s.put(`mealPlan/${p.date}`, p);
    }
  };

  const pick = async (v: Verdict) => {
    if (!plan || !item) return;
    const r = await data.log([item.newFood || item.foodIds[0]].filter(Boolean) as string[], v);
    await s.put(`mealPlan/${plan.id}`, { ...plan, id: undefined, items: plan.items.map((x, i) => (i === 0 ? { ...x, done: true, verdict: v, tryIds: r.ids, eventId: r.eventId, mealId: r.mealId } : x)) });
    toast(v === 'no le gustó' ? 'Anotado. Lo volvemos a ofrecer otro día.' : 'Anotado');
  };
  const undo = async () => {
    if (!plan || !item) return;
    const m = data.meals.find((x) => x.id === item.mealId);
    if (m) await data.removeMeal(m);
    else {
      for (const id of item.tryIds || []) await s.remove(`foodTries/${id}`);
      const ev = s.events.find((e) => e.id === item.eventId);
      if (ev) await s.deleteEvent(ev);
    }
    await s.put(`mealPlan/${plan.id}`, { ...plan, id: undefined, items: plan.items.map((x, i) => (i === 0 ? { ...x, done: false, verdict: null, tryIds: [], eventId: null, mealId: null } : x)) });
  };

  const week = plans.filter((p) => p.id >= today && p.id <= addDays(today, 6));
  const tomorrow = plans.find((p) => p.id === addDays(today, 1))?.items[0]?.newFood;
  const tried = FOODS.filter((f) => f.group !== 'grasas' && sum[f.id]).length;
  const total = FOODS.filter((f) => f.group !== 'grasas').length;
  const face = FACES.find((f) => f.v === item?.verdict);
  const companions = (item?.foodIds || []).filter((x) => x !== item?.newFood);

  const progress = (
    <button className="card mt-6 w-full p-4 text-left" onClick={() => onTab('alimentos')}>
      <span className="flex items-baseline justify-between">
        <span className="font-semibold">
          Probó {tried} de {total} alimentos
        </span>
        <Icon name="right" size={18} className="text-muted" />
      </span>
      <span className="mt-2 block h-2 overflow-hidden rounded-full bg-sand">
        <span className="block h-full rounded-full bg-forest" style={{ width: `${Math.max(2, (tried / total) * 100)}%` }} />
      </span>
    </button>
  );

  if (!plan)
    return (
      <>
        <WeekChoice data={data} />
        {progress}
        <MealsToday data={data} />
      </>
    );

  const weekEnd = week.length ? week[week.length - 1].id : today;
  const thisWeekNew = newFoodsOf(week);
  const changeWeek = async () => {
    for (const p of plans) if (p.id >= today && !p.items.some((i) => i.done)) await s.remove(`mealPlan/${p.id}`);
  };

  return (
    <>
      <section className="card mt-5 p-5">
        {nf ? (
          <>
            <p className="eyebrow">Hoy prueba</p>
            <button className="mt-2 flex w-full items-center gap-4 text-left" onClick={() => onFood(nf)}>
              <span className="text-[52px] leading-none">{emoji(nf)}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-2xl font-semibold leading-tight">{nf.name}</span>
                <span className="mt-1 block text-sm text-forest underline">Cómo prepararlo</span>
              </span>
            </button>
            {companions.length > 0 && <p className="mt-3 text-sm text-muted">Junto con algo que ya come: {companions.map(low).join(' y ')}.</p>}
            {nf.allergen && <p className="mt-3 rounded-2xl bg-sand px-3 py-2 text-sm">Es alérgeno: mejor al mediodía, sin otro alimento nuevo.</p>}
          </>
        ) : (
          <>
            <p className="eyebrow">Hoy</p>
            <p className="mt-1 text-lg font-semibold">{item ? item.label : 'Preparando el plan…'}</p>
          </>
        )}

        {item && !item.done && (
          <>
            <p className="mb-2 mt-5 text-sm font-medium">¿Cómo le fue?</p>
            <Faces onPick={pick} />
            <button className="btn btn-soft mt-3 w-full" onClick={openMeal}>
              No comió esto: anotar lo que comió
            </button>
            {nf && (
              <button className="mt-3 w-full text-center text-sm text-muted underline" onClick={() => rebuildFrom(today, [nf.id])}>
                Hoy no tengo {nf.name.toLowerCase()}: cambiar
              </button>
            )}
          </>
        )}
        {item?.done && (
          <div className="mt-5 rounded-2xl bg-sage-soft p-4 text-center">
            <p className="text-lg font-semibold text-forest">
              {face?.face} {face?.label ?? 'Comió'} ✓
            </p>
            <div className="mt-2 flex justify-center gap-4 text-sm">
              <button className="underline" onClick={() => setReact(true)}>
                Tuvo una reacción
              </button>
              <button className="text-muted underline" onClick={undo}>
                Deshacer
              </button>
            </div>
          </div>
        )}
      </section>

      {tomorrow && FOOD.get(tomorrow) && !pantry[tomorrow] && (
        <section className="card mt-3 flex items-center gap-3 p-4">
          <span className="text-3xl">{emoji(FOOD.get(tomorrow))}</span>
          <span className="min-w-0 flex-1 text-sm">
            Mañana: <strong>{nm(tomorrow)}</strong>. ¿Lo tienen?
          </span>
          <button className="chip" onClick={() => s.put(`pantry/${tomorrow}`, { have: true })}>
            Sí
          </button>
          <button
            className="chip"
            onClick={async () => {
              await data.addToShopping([tomorrow]);
              toast('Agregado a compras');
            }}
          >
            Comprar
          </button>
        </section>
      )}

      {week.length > 0 && (
        <section className="mt-6">
          <p className="mb-2 font-semibold">Esta semana</p>
          <div className="scroll-x -mx-5 flex gap-2 px-5 pb-1">
            {week.map((p) => {
              const it = p.items[0];
              const f = it?.newFood ? FOOD.get(it.newFood) : undefined;
              const d = new Date(dayStart(p.id) + 12 * 3600_000);
              const wd = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'][d.getUTCDay()];
              return (
                <button key={p.id} className={`flex w-[76px] shrink-0 flex-col items-center rounded-2xl border p-2 ${p.id === today ? 'border-forest bg-sage-soft' : 'border-line bg-card'}`} onClick={() => f && onFood(f)}>
                  <span className={`text-xs ${p.id === today ? 'font-semibold text-forest' : 'text-muted'}`}>{p.id === today ? 'Hoy' : wd}</span>
                  <span className="my-1 text-2xl">{it?.done ? '✅' : emoji(f)}</span>
                  <span className="w-full truncate text-center text-[11px]">{f?.name ?? '—'}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {!item?.done || plan.id !== today ? (
        <button className="mt-2 w-full text-center text-sm text-muted underline" onClick={changeWeek}>
          Elegir otra propuesta para esta semana
        </button>
      ) : null}

      <NextWeek data={data} start={addDays(weekEnd, 1)} skip={thisWeekNew} />

      {progress}

      <MealsToday data={data} />
      <ReactionSheet open={react} tryIds={item?.tryIds || []} onClose={() => setReact(false)} />
    </>
  );
}

/** Propuestas para la semana: una con lo que hay en casa y otra como desafío. */
function WeekChoice({ data }: { data: Data }) {
  const s = useStore();
  const today = todayKey();
  const { sum, months, settings, pantry } = data;
  const [haveOpen, setHaveOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const haveKey = Object.keys(pantry).filter((k) => pantry[k]).sort().join(',');
  const base = { foods: FOODS, recipes: RECIPES, sum, months, start: today, days: 7, allergenGap: settings.allergenGap, meals: 1 as const };
  const home = useMemo(() => buildPlan({ ...base, have: new Set(haveKey ? haveKey.split(',') : []) }), [haveKey, sum, months, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const full = useMemo(() => buildPlan(base), [sum, months, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const homeNew = newFoodsOf(home);
  const homeDays = home.filter((d) => d.items.length).length;
  const fullNew = newFoodsOf(full);
  const toBuy = missingFor(full, pantry);

  const accept = async (ps: DayPlan[], choice: 'casa' | 'desafio') => {
    setBusy(true);
    try {
      for (const p of ps) await s.put(`mealPlan/${p.date}`, { ...p, choice });
      if (choice === 'desafio' && toBuy.length) {
        const n = await data.addToShopping(toBuy);
        toast(n ? `¡Vamos! Agregué ${n} ${n === 1 ? 'cosa' : 'cosas'} a Compras.` : '¡Vamos con el desafío!');
      } else toast('¡Listo! Esta es tu semana.');
    } finally {
      setBusy(false);
    }
  };

  const Row = ({ ids }: { ids: string[] }) => (
    <div className="mt-3 flex flex-wrap gap-1.5">
      {ids.map((id) => (
        <span key={id} className="flex items-center gap-1 rounded-full bg-sand px-2.5 py-1 text-sm">
          <span>{emoji(FOOD.get(id))}</span>
          {nm(id)}
        </span>
      ))}
    </div>
  );

  return (
    <>
      <p className="mt-6 text-lg font-semibold">¿Qué intentamos esta semana?</p>
      <p className="mt-1 text-sm text-muted">Elegí la que puedas sostener. Las dos están bien.</p>

      <section className="card mt-4 p-5">
        <p className="text-lg font-semibold">🏠 Con lo que tenés en casa</p>
        {!haveKey ? (
          <>
            <p className="mt-2 text-sm">Contame qué hay en tu casa y te armo la semana sin tener que comprar nada.</p>
            <button className="btn btn-soft mt-4 w-full" onClick={() => setHaveOpen(true)}>
              Marcar lo que tengo
            </button>
          </>
        ) : (
          <>
            {homeNew.length ? (
              <>
                <p className="mt-2 text-sm">
                  {homeNew.length} {homeNew.length === 1 ? 'alimento nuevo' : 'alimentos nuevos'}, sin comprar nada:
                </p>
                <Row ids={homeNew} />
              </>
            ) : homeDays ? (
              <p className="mt-2 text-sm">Con lo que hay, esta semana repasa lo que ya come. Ningún alimento nuevo.</p>
            ) : (
              <p className="mt-2 text-sm">Con lo que marcaste todavía no alcanza para armar la semana.</p>
            )}
            <button className="btn btn-primary mt-4 w-full" disabled={busy || !homeDays} onClick={() => accept(home, 'casa')}>
              Voy a intentar esto
            </button>
            <button className="mt-3 w-full text-center text-sm text-muted underline" onClick={() => setHaveOpen(true)}>
              Cambiar lo que tengo
            </button>
          </>
        )}
      </section>

      <section className="card mt-3 p-5">
        <p className="text-lg font-semibold">🌱 Un desafío</p>
        <p className="mt-2 text-sm">
          {fullNew.length} {fullNew.length === 1 ? 'alimento nuevo' : 'alimentos nuevos'} para seguir sumando:
        </p>
        <Row ids={fullNew} />
        {toBuy.length > 0 && (
          <p className="mt-3 text-sm">
            🛒 Hay que comprar: {toBuy.slice(0, 6).map(low).join(', ')}
            {toBuy.length > 6 ? ` y ${toBuy.length - 6} más` : ''}.
          </p>
        )}
        <button className="btn btn-soft mt-4 w-full" disabled={busy || !fullNew.length} onClick={() => accept(full, 'desafio')}>
          Acepto el desafío
        </button>
        {toBuy.length > 0 && <p className="mt-2 text-center text-xs text-muted">Lo que falta se agrega solo a Compras.</p>}
      </section>
      <HaveSheet open={haveOpen} data={data} onClose={() => setHaveOpen(false)} />
    </>
  );
}

/** Lo que se propone para la semana que viene, para ir comprando. */
function NextWeek({ data, start, skip }: { data: Data; start: string; skip: string[] }) {
  const { sum, months, settings, pantry } = data;
  const ps = useMemo(
    () => buildPlan({ foods: FOODS, recipes: RECIPES, sum, months, start, days: 7, allergenGap: settings.allergenGap, meals: 1, exclude: skip }),
    [sum, months, start, skip.join(',')], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const ids = newFoodsOf(ps);
  const missing = ids.filter((id) => !pantry[id]);
  const inList = new Set(data.shopping.filter((x) => !x.done).map((x) => x.foodId));
  const pending = missing.filter((id) => !inList.has(id));
  if (!ids.length) return null;
  return (
    <section className="card mt-6 p-4">
      <p className="font-semibold">Para la semana que viene te propongo</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {ids.map((id) => (
          <span key={id} className="flex items-center gap-1 rounded-full bg-sand px-2.5 py-1 text-sm">
            <span>{emoji(FOOD.get(id))}</span>
            {nm(id)}
          </span>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted">Es una idea: cuando termine esta semana vas a poder elegir de nuevo.</p>
      {pending.length > 0 ? (
        <button
          className="btn btn-soft mt-3 w-full"
          onClick={async () => {
            const n = await data.addToShopping(pending);
            toast(`Agregué ${n} a Compras`);
          }}
        >
          🛒 Ir comprando lo que falta ({pending.length})
        </button>
      ) : missing.length > 0 ? (
        <p className="mt-3 text-sm">✓ Ya está en Compras.</p>
      ) : null}
    </section>
  );
}

/** Marcar rápido qué alimentos hay en casa */
function HaveSheet({ open, data, onClose }: { open: boolean; data: Data; onClose: () => void }) {
  const s = useStore();
  const groups = [...new Set(FOODS.filter((f) => f.group !== 'grasas').map((f) => f.group))];
  return (
    <Sheet open={open} onClose={onClose} title="¿Qué tenés en casa?">
      <p className="-mt-1 text-sm text-muted">Tocá lo que tenés. Lo podés cambiar cuando quieras.</p>
      {groups.map((g) => (
        <div key={g} className="mt-4">
          <p className="eyebrow mb-2 capitalize">{g}</p>
          <div className="grid grid-cols-4 gap-2">
            {FOODS.filter((f) => f.group === g).map((f) => {
              const on = !!data.pantry[f.id];
              return (
                <button key={f.id} aria-pressed={on} className={`flex flex-col items-center rounded-2xl border p-2 ${on ? 'border-forest bg-sage-soft' : 'border-line bg-card'}`} onClick={() => s.put(`pantry/${f.id}`, { have: !on })}>
                  <span className="text-2xl">{emoji(f)}</span>
                  <span className="mt-1 w-full truncate text-center text-[11px]">{f.name}</span>
                  {on && <span className="text-[10px] font-semibold text-forest">✓ hay</span>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <button className="btn btn-primary mt-6 w-full" onClick={onClose}>
        Listo
      </button>
    </Sheet>
  );
}

const MEAL = new Map(MEAL_TYPES.map((m) => [m.v, m]));

/** Abre la hoja para anotar una comida desde cualquier lado de la app */
export const openMeal = () => window.dispatchEvent(new Event('nn-meal'));

/** Hoja global para anotar lo que comió (la usa el botón + del medio) */
export function MealHost() {
  const data = useFood();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const f = () => setOpen(true);
    window.addEventListener('nn-meal', f);
    return () => window.removeEventListener('nn-meal', f);
  }, []);
  return <MealSheet data={data} meal={null} open={open} onClose={() => setOpen(false)} />;
}

/** Lo que comió hoy, con horario, y el botón para registrar una comida */
function MealsToday({ data }: { data: Data }) {
  const [edit, setEdit] = useState<MealLog | 'new' | null>(null);
  const today = todayKey();
  const list = data.meals.filter((m) => todayKey(m.at) === today);
  return (
    <section className="mt-6">
      <div className="flex items-baseline justify-between">
        <p className="font-semibold">Lo que comió hoy</p>
        <span className="text-xs text-muted">{list.length ? `${list.length} ${list.length === 1 ? 'comida' : 'comidas'}` : ''}</span>
      </div>
      {list.length > 0 && (
        <div className="card mt-2 px-4">
          {list.map((m) => {
            const face = FACES.find((f) => f.v === m.verdict);
            return (
              <button key={m.id} className="flex w-full items-center gap-3 border-b border-line py-3 text-left last:border-0" onClick={() => setEdit(m)}>
                <span className="w-12 shrink-0 text-sm font-semibold tabular-nums">{hhmm(m.at)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs text-muted">
                    {MEAL.get(m.meal)?.icon} {MEAL.get(m.meal)?.label}
                  </span>
                  <span className="block truncate text-sm">
                    {[...m.foodIds.map((id) => `${emoji(FOOD.get(id))} ${nm(id)}`), ...(m.other ? [m.other] : [])].join(', ')}
                  </span>
                </span>
                {face && <span className="text-xl">{face.face}</span>}
              </button>
            );
          })}
        </div>
      )}
      <button className="btn btn-soft mt-3 w-full" onClick={() => setEdit('new')}>
        <Icon name="plus" size={18} /> Registrar una comida
      </button>
      <MealSheet data={data} meal={edit === 'new' ? null : edit} open={!!edit} onClose={() => setEdit(null)} />
    </section>
  );
}

/** Registrar o corregir una comida: cuál fue, a qué hora, qué comió y cómo le fue */
function MealSheet({ data, meal, open, onClose }: { data: Data; meal: MealLog | null; open: boolean; onClose: () => void }) {
  const [when, setWhen] = useState('');
  const [type, setType] = useState<MealType>('almuerzo');
  const [typeTouched, setTypeTouched] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const [other, setOther] = useState('');
  const [verdict, setVerdict] = useState<Verdict | undefined>();
  const [notes, setNotes] = useState('');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);

  useEffect(() => {
    if (!open) return;
    const at = meal?.at ?? Date.now();
    setWhen(toLocalInput(at));
    setType(meal?.meal ?? mealFor(minuteOfDay(at)));
    setTypeTouched(!!meal);
    setSel(meal?.foodIds ?? []);
    setOther(meal?.other ?? '');
    setVerdict(meal?.verdict);
    setNotes(meal?.notes ?? '');
    setQ('');
    setConfirmDel(false);
  }, [open, meal?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const known = FOODS.filter((f) => f.group !== 'grasas' && data.sum[f.id]);
  const query = q.trim().toLowerCase();
  const list = (query ? FOODS.filter((f) => f.group !== 'grasas' && f.name.toLowerCase().includes(query)) : known.length ? known : FOODS.filter((f) => f.group !== 'grasas')).slice(0, 60);
  const toggle = (id: string) => {
    setSel(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);
    if (query) setQ('');
  };
  const ok = !!when && (sel.length > 0 || other.trim().length > 0);

  const save = async () => {
    const at = fromLocalInput(when);
    if (!Number.isFinite(at)) return toast('Revisá la hora');
    if (at > Date.now() + 5 * 60_000) return toast('La hora no puede ser en el futuro');
    setBusy(true);
    try {
      await data.log(sel, verdict, { at, meal: type, other: other.trim() || undefined, notes: notes.trim() || undefined, replace: meal || undefined });
      toast(meal ? 'Comida corregida' : 'Comida registrada');
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title={meal ? 'Corregir comida' : 'Registrar una comida'}>
      <p className="eyebrow mb-2">¿A qué hora?</p>
      <input
        type="datetime-local"
        className="field"
        value={when}
        onChange={(e) => {
          setWhen(e.target.value);
          const t = fromLocalInput(e.target.value);
          if (!typeTouched && Number.isFinite(t)) setType(mealFor(minuteOfDay(t)));
        }}
      />

      <p className="eyebrow mb-2 mt-5">¿Qué comida fue?</p>
      <div className="flex flex-wrap gap-2">
        {MEAL_TYPES.map((m) => (
          <button
            key={m.v}
            className="chip"
            aria-pressed={type === m.v}
            onClick={() => {
              setType(m.v);
              setTypeTouched(true);
            }}
          >
            {m.icon} {m.label}
          </button>
        ))}
      </div>

      <p className="eyebrow mb-2 mt-5">¿Qué comió?</p>
      {sel.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {sel.map((id) => (
            <button key={id} className="chip" aria-pressed onClick={() => toggle(id)}>
              {emoji(FOOD.get(id))} {nm(id)} ✕
            </button>
          ))}
        </div>
      )}
      <input className="field" placeholder="Buscar un alimento" value={q} onChange={(e) => setQ(e.target.value)} />
      {!query && known.length > 0 && <p className="mt-2 text-xs text-muted">Estos son los que ya probó. Para otros, buscalos.</p>}
      <div className="mt-2 grid max-h-[34vh] grid-cols-4 gap-2 overflow-y-auto">
        {list.map((f) => (
          <button key={f.id} className={`flex flex-col items-center rounded-2xl border p-2 ${sel.includes(f.id) ? 'border-forest bg-sage-soft' : 'border-line bg-card'}`} onClick={() => toggle(f.id)}>
            <span className="text-2xl">{emoji(f)}</span>
            <span className="mt-1 w-full truncate text-center text-[11px]">{f.name}</span>
          </button>
        ))}
      </div>
      <input className="field mt-3" placeholder="Otra cosa (ej.: puré casero, galletita)" maxLength={120} value={other} onChange={(e) => setOther(e.target.value)} />

      <p className="eyebrow mb-2 mt-5">¿Cómo le fue?</p>
      <div className="grid grid-cols-3 gap-2">
        {FACES.map((f) => (
          <button key={f.v} aria-pressed={verdict === f.v} className={`flex flex-col items-center rounded-2xl border-2 py-2 ${verdict === f.v ? 'border-forest bg-sage-soft' : 'border-line bg-card'}`} onClick={() => setVerdict(verdict === f.v ? undefined : f.v)}>
            <span className="text-2xl">{f.face}</span>
            <span className="text-xs">{f.label}</span>
          </button>
        ))}
      </div>

      <input className="field mt-4" placeholder="Nota (opcional): cuánto comió, cómo lo preparaste…" maxLength={300} value={notes} onChange={(e) => setNotes(e.target.value)} />

      <button className="btn btn-primary mt-5 w-full" disabled={!ok || busy} onClick={save}>
        {meal ? 'Guardar cambios' : 'Guardar comida'}
      </button>
      {meal &&
        (confirmDel ? (
          <button
            className="btn btn-ghost mt-2 w-full text-danger"
            onClick={async () => {
              await data.removeMeal(meal);
              toast('Comida borrada');
              onClose();
            }}
          >
            Sí, borrar esta comida
          </button>
        ) : (
          <button className="mt-3 w-full text-center text-sm text-muted underline" onClick={() => setConfirmDel(true)}>
            Borrar esta comida
          </button>
        ))}
    </Sheet>
  );
}

function ReactionSheet({ open, tryIds, onClose }: { open: boolean; tryIds: string[]; onClose: () => void }) {
  const s = useStore();
  const tries = useCol<FoodTry>('foodTries');
  const [strong, setStrong] = useState(false);
  const close = () => {
    setStrong(false);
    onClose();
  };
  const mark = async (reaction: 'leve' | 'consultar') => {
    for (const id of tryIds) {
      const t = tries.find((x) => x.id === id);
      if (t) await s.put(`foodTries/${id}`, { ...t, reaction });
    }
    if (reaction === 'consultar') setStrong(true);
    else {
      toast('Anotado. Consultalo con el pediatra antes de volver a darlo.');
      close();
    }
  };
  return (
    <Sheet open={open} onClose={close} title="¿Qué reacción tuvo?">
      {strong ? (
        <>
          <p className="rounded-2xl bg-terra-soft p-4 text-terra-ink">
            Si le cuesta respirar, se le hinchan labios o cara, vomita varias veces o está muy decaída: <strong>llamá al 911</strong>. Si no, consultá hoy con el pediatra.
          </p>
          <button className="btn btn-primary mt-4 w-full" onClick={close}>
            Entendido
          </button>
        </>
      ) : (
        <div className="space-y-2">
          <button className="btn btn-soft w-full" onClick={() => mark('leve')}>
            Algo leve: ronchitas, cola paspada
          </button>
          <button className="btn btn-soft w-full" onClick={() => mark('consultar')}>
            Algo que me preocupa
          </button>
        </div>
      )}
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
const FILTERS = [
  { k: 'todos', label: 'Todos' },
  { k: 'sin probar', label: 'Sin probar' },
  { k: 'le gustó', label: 'Le gustan' },
  { k: 'no', label: 'No le gustan' },
] as const;
const MARK: Record<string, string> = { 'le gustó': '😋', 'más o menos': '😐', 'no le gustó': '🙅', reacción: '⚠️' };

function FoodGrid({ data, onFood }: { data: Data; onFood: (f: FoodT) => void }) {
  const [f, setF] = useState<(typeof FILTERS)[number]['k']>('todos');
  const [q, setQ] = useState('');
  const st = (x: FoodT) => data.sum[x.id]?.state || 'sin probar';
  const list = FOODS.filter((x) => x.group !== 'grasas')
    .filter((x) => (f === 'todos' ? true : f === 'no' ? st(x) === 'no le gustó' || st(x) === 'reacción' : st(x) === f))
    .filter((x) => x.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <div className="scroll-x -mx-5 mt-5 flex gap-2 px-5">
        {FILTERS.map((x) => (
          <button key={x.k} className="chip shrink-0" aria-pressed={f === x.k} onClick={() => setF(x.k)}>
            {x.label}
          </button>
        ))}
      </div>
      <input className="field mt-3" placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="mt-3 grid grid-cols-3 gap-2">
        {list.map((x) => (
          <button key={x.id} className={`relative flex flex-col items-center rounded-2xl border p-3 ${data.sum[x.id] ? 'border-line bg-card' : 'border-dashed border-line'}`} onClick={() => onFood(x)}>
            {MARK[st(x)] && <span className="absolute right-1.5 top-1 text-sm">{MARK[st(x)]}</span>}
            <span className={`text-3xl ${data.sum[x.id] ? '' : 'opacity-60'}`}>{emoji(x)}</span>
            <span className="mt-1 text-center text-[12px] leading-tight">{x.name}</span>
          </button>
        ))}
      </div>
      {!list.length && <p className="py-8 text-center text-sm text-muted">Nada por acá todavía.</p>}
    </>
  );
}

function FoodSheet({ food, data, onClose }: { food: FoodT | null; data: Data; onClose: () => void }) {
  const s = useStore();
  if (!food) return null;
  const sm = data.sum[food.id];
  const hist = data.tries.filter((t) => t.foodId === food.id).slice(0, 3);
  return (
    <Sheet open onClose={onClose} title={`${emoji(food)} ${food.name}`}>
      <p className="text-sm text-muted">{sm ? `Lo probó ${sm.tries} ${sm.tries === 1 ? 'vez' : 'veces'} · la última: ${sm.last}` : 'Todavía no lo probó'}</p>
      <p className="mt-4">{food.prepare}</p>
      {food.choking && <p className="mt-3 rounded-2xl bg-terra-soft px-3 py-2 text-sm text-terra-ink">⚠️ {food.choking}</p>}
      {food.allergen && <p className="mt-3 rounded-2xl bg-sand px-3 py-2 text-sm">Es alérgeno: la primera vez, al mediodía y sin otro alimento nuevo.</p>}
      {food.tip && <p className="mt-3 text-sm text-muted">{food.tip}</p>}
      <p className="mb-2 mt-5 text-sm font-medium">¿Lo comió hoy?</p>
      <Faces
        small
        onPick={async (v) => {
          await data.log([food.id], v);
          toast('Anotado');
          onClose();
        }}
      />
      <label className="mt-4 flex min-h-11 items-center justify-between gap-3">
        <span>Lo tenemos en casa</span>
        <input type="checkbox" className="h-5 w-5 accent-[var(--forest)]" checked={!!data.pantry[food.id]} onChange={(e) => s.put(`pantry/${food.id}`, { have: e.target.checked })} />
      </label>
      {hist.length > 0 && <p className="mt-3 text-xs text-muted">{hist.map((t) => `${shortDate(t.at)}: ${FACES.find((f) => f.v === t.verdict)?.face ?? ''}${t.reaction !== 'ninguna' ? ' ⚠️' : ''}`).join(' · ')}</p>}
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
function Recipes({ data }: { data: Data }) {
  const s = useStore();
  const [open, setOpen] = useState<Recipe | null>(null);
  const [ate, setAte] = useState(false);
  const main = (r: Recipe) => r.foods.filter((f) => FOOD.get(f)?.group !== 'grasas');
  const list = RECIPES.filter((r) => r.fromMonths <= Math.max(6, data.months))
    .map((r) => ({ r, untried: main(r).filter((f) => !data.sum[f]), missing: main(r).filter((f) => !data.pantry[f]) }))
    .sort((a, b) => a.untried.length - b.untried.length || a.missing.length - b.missing.length);
  const close = () => {
    setOpen(null);
    setAte(false);
  };
  return (
    <>
      <div className="mt-5 space-y-2">
        {list.map(({ r, untried, missing }) => (
          <button key={r.id} className="card w-full p-4 text-left" onClick={() => setOpen(r)}>
            <span className="text-2xl tracking-widest">{main(r).map((f) => emoji(FOOD.get(f))).join('')}</span>
            <span className="mt-1 block font-semibold leading-snug">{r.title}</span>
            <span className="mt-1 block text-xs text-muted">
              ⏱ {r.minutes} min
              {missing.length ? ` · falta: ${missing.map(low).join(', ')}` : ' · ✓ tienen todo'}
              {untried.length ? ' · 🆕 tiene algo que no probó' : ''}
            </span>
          </button>
        ))}
      </div>
      {open && (
        <Sheet open onClose={close} title={open.title}>
          <p className="text-sm text-muted">
            ⏱ {open.minutes} min · {open.texture}
          </p>
          <p className="mb-2 mt-4 font-semibold">¿Qué hay en casa?</p>
          <div className="flex flex-wrap gap-2">
            {main(open).map((f) => (
              <button key={f} className="chip" aria-pressed={!!data.pantry[f]} onClick={() => s.put(`pantry/${f}`, { have: !data.pantry[f] })}>
                {emoji(FOOD.get(f))} {nm(f)} {data.pantry[f] ? '✓' : ''}
              </button>
            ))}
          </div>
          <p className="mb-1 mt-5 font-semibold">Ingredientes</p>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {open.ingredients.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
          <p className="mb-1 mt-5 font-semibold">Cómo se hace</p>
          <ol className="list-decimal space-y-1.5 pl-5 text-sm">
            {open.steps.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ol>
          {ate ? (
            <>
              <p className="mb-2 mt-5 text-sm font-medium">¿Cómo le fue?</p>
              <Faces
                small
                onPick={async (v) => {
                  await data.log(main(open), v);
                  toast('Anotado');
                  close();
                }}
              />
            </>
          ) : (
            <div className="mt-6 flex gap-2">
              {main(open).some((f) => !data.pantry[f]) && (
                <button
                  className="btn btn-soft flex-1"
                  onClick={async () => {
                    const n = await data.addToShopping(main(open).filter((f) => !data.pantry[f]));
                    toast(n ? 'Agregado a compras' : 'Ya estaba en la lista');
                  }}
                >
                  🛒 Lo que falta
                </button>
              )}
              <button className="btn btn-primary flex-1" onClick={() => setAte(true)}>
                La comió hoy
              </button>
            </div>
          )}
        </Sheet>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
function Shopping({ data }: { data: Data }) {
  const s = useStore();
  const [text, setText] = useState('');
  const pending = data.shopping.filter((x) => !x.done);
  const done = data.shopping.filter((x) => x.done);
  const add = async () => {
    const t = text.trim();
    if (!t) return;
    const match = FOODS.find((f) => f.name.toLowerCase() === t.toLowerCase());
    const id = newId();
    await s.put(`shopping/${id}`, { id, text: t, foodId: match?.id, done: false, createdAt: Date.now() });
    setText('');
  };
  const toggle = async (x: Shop) => {
    await s.put(`shopping/${x.id}`, { ...x, done: !x.done });
    if (!x.done && x.foodId) await s.put(`pantry/${x.foodId}`, { have: true });
  };
  const row = (x: Shop) => (
    <button key={x.id} className={`flex min-h-12 w-full items-center gap-3 border-b border-line py-2 text-left last:border-0 ${x.done ? 'text-muted line-through' : ''}`} onClick={() => toggle(x)}>
      <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg border ${x.done ? 'border-forest bg-forest text-on-forest' : 'border-line'}`}>{x.done && <Icon name="check" size={14} />}</span>
      <span className="text-xl">{x.foodId ? emoji(FOOD.get(x.foodId)) : '🛒'}</span>
      {x.text}
    </button>
  );
  return (
    <>
      <div className="mt-5 flex gap-2">
        <input className="field flex-1" placeholder="Agregar algo" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button className="btn btn-primary" onClick={add} aria-label="Agregar">
          <Icon name="plus" size={18} />
        </button>
      </div>
      {pending.length ? <div className="card mt-4 px-4">{pending.map(row)}</div> : <p className="py-10 text-center text-muted">🛒 La lista está vacía</p>}
      {done.length > 0 && (
        <>
          <div className="mb-2 mt-6 flex items-center justify-between">
            <p className="font-semibold">Comprado</p>
            <button
              className="text-sm text-forest"
              onClick={async () => {
                for (const x of done) await s.remove(`shopping/${x.id}`);
              }}
            >
              Borrar
            </button>
          </div>
          <div className="card px-4">{done.map(row)}</div>
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
function GuideSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Guía">
      <ul className="list-disc space-y-1.5 pl-5 text-sm">
        {INTRO_PLAN.points.map((p, i) => (
          <li key={i}>{p}</li>
        ))}
      </ul>
      <div className="mt-4 space-y-2">
        {FEEDING_GUIDES.map((g) => (
          <details key={g.id} className="rounded-2xl border border-line px-4">
            <summary className="min-h-12 cursor-pointer py-3 font-medium">{g.title}</summary>
            <ul className="mb-3 list-disc space-y-1.5 pl-5 text-sm">
              {g.points.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          </details>
        ))}
      </div>
      <p className="mt-4 text-xs text-muted">
        Fuentes:{' '}
        {FOOD_SOURCES.map((x, i) => (
          <span key={i}>
            {i > 0 && ' · '}
            <a href={x.url} target="_blank" rel="noreferrer" className="underline">
              {x.label}
            </a>
          </span>
        ))}
      </p>
      <p className="mt-3 text-xs text-muted">Es orientación general. Ante dudas, el pediatra. Urgencias: 911.</p>
    </Sheet>
  );
}
