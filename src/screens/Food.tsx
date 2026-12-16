import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../lib/store';
import { useCol } from '../lib/useCol';
import { newId } from '../lib/backend';
import { FEEDING_GUIDES, FOODS, FOOD_SOURCES, INTRO_PLAN, RECIPES, type Food as FoodT, type Recipe } from '../content/foods';
import { emoji } from '../content/foodEmoji';
import { buildPlan, summarize, type DayPlan, type FoodTry, type Verdict } from '../lib/food';
import { addDays, ageOf, dayStart, shortDate, todayKey } from '../lib/time';
import { Icon, Sheet, toast } from '../components/ui';

type Tab = 'hoy' | 'alimentos' | 'recetas' | 'compras';
type Settings = { id: string; started: boolean; startDate?: string; reminder: string; allergenGap: number };
type Pantry = { id: string; have: boolean };
type Shop = { id: string; text: string; foodId?: string; done: boolean; createdAt: number };
type PlanDoc = DayPlan & { id: string };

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

  /** Anota que probó uno o varios alimentos */
  const log = async (foodIds: string[], verdict: Verdict, at = Date.now()) => {
    const ids: string[] = [];
    for (const foodId of foodIds) {
      const id = newId();
      ids.push(id);
      await s.put(`foodTries/${id}`, { id, foodId, at, verdict, reaction: 'ninguna', by: s.me });
    }
    const ev = await s.saveEvent({ kind: 'solids', start: at, end: at, notes: foodIds.map(nm).join(', ') + ` · ${verdict}` });
    return { ids, eventId: ev.id };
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
  return { tries, sum, pantry, shopping, plans, settings, months, log, addToShopping };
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

  // Arma el plan de los próximos 7 días si falta (también lo usan los avisos)
  const making = useRef(false);
  useEffect(() => {
    if (making.current || plan) return;
    making.current = true;
    (async () => {
      const ps = buildPlan({ foods: FOODS, recipes: RECIPES, sum, months, start: today, days: 7, allergenGap: settings.allergenGap, meals: 1 });
      for (const p of ps) if (!plans.some((x) => x.id === p.date)) await s.put(`mealPlan/${p.date}`, p);
    })().finally(() => (making.current = false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, today]);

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
    await s.put(`mealPlan/${plan.id}`, { ...plan, id: undefined, items: plan.items.map((x, i) => (i === 0 ? { ...x, done: true, verdict: v, tryIds: r.ids, eventId: r.eventId } : x)) });
    toast(v === 'no le gustó' ? 'Anotado. Lo volvemos a ofrecer otro día.' : 'Anotado');
  };
  const undo = async () => {
    if (!plan || !item) return;
    for (const id of item.tryIds || []) await s.remove(`foodTries/${id}`);
    const ev = s.events.find((e) => e.id === item.eventId);
    if (ev) await s.deleteEvent(ev);
    await s.put(`mealPlan/${plan.id}`, { ...plan, id: undefined, items: plan.items.map((x, i) => (i === 0 ? { ...x, done: false, verdict: null, tryIds: [], eventId: null } : x)) });
  };

  const week = plans.filter((p) => p.id >= today && p.id <= addDays(today, 6));
  const tomorrow = plans.find((p) => p.id === addDays(today, 1))?.items[0]?.newFood;
  const tried = FOODS.filter((f) => f.group !== 'grasas' && sum[f.id]).length;
  const total = FOODS.filter((f) => f.group !== 'grasas').length;
  const face = FACES.find((f) => f.v === item?.verdict);
  const companions = (item?.foodIds || []).filter((x) => x !== item?.newFood);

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
                  <span className="text-xs text-muted">{p.id === today ? 'Hoy' : wd}</span>
                  <span className="my-1 text-2xl">{it?.done ? '✅' : emoji(f)}</span>
                  <span className="w-full truncate text-center text-[11px]">{f?.name ?? '—'}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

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

      <OtherFood data={data} />
      <ReactionSheet open={react} tryIds={item?.tryIds || []} onClose={() => setReact(false)} />
    </>
  );
}

/** Anotar algo que comió fuera del plan */
function OtherFood({ data }: { data: Data }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string[]>([]);
  const list = FOODS.filter((f) => f.group !== 'grasas' && f.name.toLowerCase().includes(q.trim().toLowerCase()));
  const close = () => {
    setOpen(false);
    setSel([]);
    setQ('');
  };
  return (
    <>
      <button className="btn btn-ghost mt-3 w-full" onClick={() => setOpen(true)}>
        <Icon name="plus" size={18} /> Comió otra cosa
      </button>
      <Sheet open={open} onClose={close} title="¿Qué comió?">
        <input className="field" placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="mt-3 grid max-h-[40vh] grid-cols-3 gap-2 overflow-y-auto">
          {list.map((f) => (
            <button key={f.id} className={`flex flex-col items-center rounded-2xl border p-2 ${sel.includes(f.id) ? 'border-forest bg-sage-soft' : 'border-line bg-card'}`} onClick={() => setSel(sel.includes(f.id) ? sel.filter((x) => x !== f.id) : [...sel, f.id])}>
              <span className="text-2xl">{emoji(f)}</span>
              <span className="mt-1 text-center text-[12px] leading-tight">{f.name}</span>
            </button>
          ))}
        </div>
        {sel.length > 0 && (
          <>
            <p className="mb-2 mt-4 text-sm font-medium">¿Cómo le fue?</p>
            <Faces
              small
              onPick={async (v) => {
                await data.log(sel, v);
                toast('Anotado');
                close();
              }}
            />
          </>
        )}
      </Sheet>
    </>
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
