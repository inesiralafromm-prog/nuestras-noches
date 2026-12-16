import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import { useCol } from '../lib/useCol';
import { newId } from '../lib/backend';
import { FEEDING_GUIDES, FOODS, FOOD_SOURCES, INTRO_PLAN, RECIPES, type Food as FoodT, type Recipe } from '../content/foods';
import { REACTIONS, VERDICTS, buildPlan, nextNewFoods, recipesFor, summarize, type DayPlan, type FoodSummary, type FoodTry, type Reaction, type Verdict } from '../lib/food';
import { addDays, ageOf, dayStart, fromLocalInput, hhmm, shortDate, toLocalInput, todayKey } from '../lib/time';
import { Empty, Icon, Section, Sheet, toast } from '../components/ui';

type Tab = 'hoy' | 'alimentos' | 'recetas' | 'compras' | 'guia';
type Settings = { id: string; started: boolean; startDate?: string; reminder: string; meals: 1 | 2; allergenGap: number };
type Pantry = { id: string; have: boolean };
type Shop = { id: string; text: string; foodId?: string; done: boolean; createdAt: number };
type MealPlanDoc = DayPlan & { id: string };

const FOOD = new Map(FOODS.map((f) => [f.id, f]));
const FATS = new Set(FOODS.filter((f) => f.group === 'grasas').map((f) => f.id));
const DEFAULTS: Settings = { id: 'settings', started: false, reminder: '12:30', meals: 1, allergenGap: 3 };

function useFoodData() {
  const tries = useCol<FoodTry>('foodTries', (a, b) => b.at - a.at);
  const pantryList = useCol<Pantry>('pantry');
  const shopping = useCol<Shop>('shopping', (a, b) => a.createdAt - b.createdAt);
  const plans = useCol<MealPlanDoc>('mealPlan', (a, b) => a.id.localeCompare(b.id));
  const feeding = useCol<Settings>('feeding');
  const settings = { ...DEFAULTS, ...(feeding.find((x) => x.id === 'settings') || {}) };
  const sum = useMemo(() => summarize(tries), [tries]);
  const pantry = useMemo(() => Object.fromEntries(pantryList.map((p) => [p.id, p.have])), [pantryList]);
  return { tries, sum, pantry, shopping, plans, settings };
}

export function Food() {
  const [tab, setTab] = useState<Tab>(() => (sessionStorage.getItem('nn-food-tab') as Tab) || 'hoy');
  useEffect(() => {
    try {
      sessionStorage.setItem('nn-food-tab', tab);
    } catch {
      /* opcional */
    }
  }, [tab]);
  const data = useFoodData();
  const [log, setLog] = useState<{ foodIds: string[]; plan?: { date: string; index: number } } | null>(null);
  const [food, setFood] = useState<FoodT | null>(null);
  return (
    <div>
      <header className="pt-4">
        <h1 className="font-serif text-[38px] leading-none text-forest">Comidas</h1>
        <div className="scroll-x mt-4 flex gap-1 rounded-full bg-sand p-1 text-[13px]">
          {(
            [
              ['hoy', 'Hoy'],
              ['alimentos', 'Alimentos'],
              ['recetas', 'Recetas'],
              ['compras', 'Compras'],
              ['guia', 'Guía'],
            ] as const
          ).map(([k, l]) => (
            <button key={k} className={`min-h-10 flex-1 whitespace-nowrap rounded-full px-2 ${tab === k ? 'bg-card font-semibold' : ''}`} onClick={() => setTab(k)}>
              {l}
            </button>
          ))}
        </div>
      </header>
      {tab === 'hoy' && <TodayFood data={data} onLog={setLog} onFood={setFood} onTab={setTab} />}
      {tab === 'alimentos' && <FoodList data={data} onFood={setFood} />}
      {tab === 'recetas' && <Recipes data={data} onLog={setLog} />}
      {tab === 'compras' && <Shopping data={data} />}
      {tab === 'guia' && <Guide />}
      <LogMeal open={!!log} init={log} data={data} onClose={() => setLog(null)} />
      <FoodSheet food={food} data={data} onClose={() => setFood(null)} onLog={(id) => setLog({ foodIds: [id] })} />
      <p className="mt-10 text-center text-xs text-muted">
        Orientación general basada en guías (OMS, MSP, AAP, NHS). Ante dudas, consultá al pediatra. Si hay dificultad para respirar, hinchazón de cara o labios, o mucho decaimiento: <strong>911</strong>.
      </p>
    </div>
  );
}

type Data = ReturnType<typeof useFoodData>;

const STATE_STYLE: Record<string, string> = {
  'sin probar': 'bg-sand text-ink',
  'le gustó': 'bg-sage-soft text-forest',
  'más o menos': 'bg-lav text-lav-ink',
  'no le gustó': 'bg-terra-soft text-terra-ink',
  reacción: 'bg-terra text-white',
};

function Badge({ s }: { s?: FoodSummary }) {
  const st = s?.state || 'sin probar';
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] ${STATE_STYLE[st]}`}>{st === 'sin probar' ? 'Sin probar' : st === 'reacción' ? 'Reacción' : st.charAt(0).toUpperCase() + st.slice(1)}</span>;
}

// ---------------------------------------------------------------------------
function TodayFood({ data, onLog, onFood, onTab }: { data: Data; onLog: (x: { foodIds: string[]; plan?: { date: string; index: number } }) => void; onFood: (f: FoodT) => void; onTab: (t: Tab) => void }) {
  const s = useStore();
  const today = todayKey();
  const months = s.family?.birth ? ageOf(s.family.birth).months : 6;
  const { settings, sum, plans, pantry, tries } = data;
  const todayPlan = plans.find((p) => p.id === today);
  const week = plans.filter((p) => p.id >= today && p.id <= addDays(today, 6));
  const tried = FOODS.filter((f) => sum[f.id]).length;
  const allergens = FOODS.filter((f) => f.allergen);
  const allergensTried = allergens.filter((f) => sum[f.id]);
  const next = nextNewFoods(FOODS, sum, months).slice(0, 4);
  const needed = [...new Set(week.flatMap((p) => p.items.flatMap((i) => (i.done ? [] : i.foodIds))))].filter((id) => !pantry[id]);
  const [busy, setBusy] = useState(false);

  const makePlan = async () => {
    setBusy(true);
    try {
      const ps = buildPlan({ foods: FOODS, recipes: RECIPES, sum, months, start: today, days: 7, allergenGap: settings.allergenGap, meals: settings.meals });
      for (const p of ps) {
        const old = plans.find((x) => x.id === p.date);
        if (old?.items.some((i) => i.done)) continue; // no pisar días ya empezados
        await s.put(`mealPlan/${p.date}`, p);
      }
      toast('Plan de la semana listo');
    } finally {
      setBusy(false);
    }
  };

  if (!settings.started)
    return (
      <div className="mt-5 space-y-4">
        <div className="card p-5">
          <p className="eyebrow">Alimentación complementaria</p>
          <h2 className="mt-1 text-xl font-semibold">{INTRO_PLAN.title}</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm">
            {INTRO_PLAN.points.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
          <button
            className="btn btn-primary mt-5 w-full"
            onClick={async () => {
              await s.put('feeding/settings', { ...settings, started: true, startDate: today });
              toast('¡Empezamos!');
            }}
          >
            Empezar con las comidas
          </button>
          <button className="btn btn-ghost mt-2 w-full" onClick={() => onTab('guia')}>
            Leer la guía primero
          </button>
        </div>
      </div>
    );

  return (
    <>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <div className="card p-4">
          <p className="text-2xl font-semibold tabular-nums">
            {tried}
            <span className="text-base font-normal text-muted"> / {FOODS.length}</span>
          </p>
          <p className="text-xs text-muted">alimentos probados</p>
        </div>
        <div className="card p-4">
          <p className="text-2xl font-semibold tabular-nums">
            {allergensTried.length}
            <span className="text-base font-normal text-muted"> / {allergens.length}</span>
          </p>
          <p className="text-xs text-muted">alérgenos ofrecidos</p>
        </div>
      </div>

      <Section title="Hoy">
        {todayPlan?.items.length ? (
          <div className="space-y-2">
            {todayPlan.items.map((it, i) => (
              <div key={i} className="card p-4">
                <div className="flex items-start justify-between gap-3">
                  <span>
                    <span className="eyebrow">{it.slot === 'almuerzo' ? 'Almuerzo' : 'Cena'}</span>
                    <span className="block font-semibold">{it.label}</span>
                  </span>
                  {it.done ? <span className="rounded-full bg-sage-soft px-2 py-0.5 text-xs text-forest">Comió ✓</span> : null}
                </div>
                {it.newFood && FOOD.get(it.newFood) && (
                  <button className="mt-2 text-left text-sm text-forest underline" onClick={() => onFood(FOOD.get(it.newFood!)!)}>
                    Cómo preparar {FOOD.get(it.newFood)!.name.toLowerCase()}
                  </button>
                )}
                {!it.done && (
                  <button className="btn btn-primary mt-3 w-full" onClick={() => onLog({ foodIds: it.foodIds, plan: { date: today, index: i } })}>
                    Ya comió: anotar qué tal
                  </button>
                )}
              </div>
            ))}
            {todayPlan.why?.length > 0 && (
              <ul className="space-y-1 px-1 text-xs text-muted">
                {todayPlan.why.map((w, i) => (
                  <li key={i}>· {w}</li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <Empty icon="spoon" title="Todavía no hay plan para hoy" text="Armá el plan de la semana: un alimento nuevo por día, con los alérgenos espaciados." />
        )}
        <div className="mt-3 flex gap-2">
          <button className="btn btn-soft flex-1" disabled={busy} onClick={makePlan}>
            {week.length ? 'Rehacer el plan' : 'Armar plan de la semana'}
          </button>
          <button className="btn btn-ghost flex-1" onClick={() => onLog({ foodIds: [] })}>
            Anotar otra comida
          </button>
        </div>
      </Section>

      {week.length > 1 && (
        <Section title="Esta semana">
          <div className="card px-4">
            {week.map((p) => (
              <div key={p.id} className="border-b border-line py-3 last:border-0">
                <p className="text-xs text-muted">{p.id === today ? 'Hoy' : shortDate(dayStart(p.id) + 12 * 3600_000)}</p>
                {p.items.map((it, i) => (
                  <p key={i} className={`text-sm ${it.done ? 'text-muted line-through' : ''}`}>
                    {it.label}
                  </p>
                ))}
              </div>
            ))}
          </div>
        </Section>
      )}

      {needed.length > 0 && (
        <Section title="Para el plan te falta">
          <div className="card p-4">
            <div className="flex flex-wrap gap-2">
              {needed.map((id) => (
                <button key={id} className="chip" onClick={() => s.put(`pantry/${id}`, { have: true })}>
                  {FOOD.get(id)?.name} <span className="text-xs text-muted">· lo tengo</span>
                </button>
              ))}
            </div>
            <button
              className="btn btn-soft mt-3 w-full"
              onClick={async () => {
                const have = new Set(data.shopping.filter((x) => !x.done && x.foodId).map((x) => x.foodId));
                for (const id of needed.filter((x) => !have.has(x))) {
                  const sid = newId();
                  await s.put(`shopping/${sid}`, { id: sid, text: FOOD.get(id)!.name, foodId: id, done: false, createdAt: Date.now() });
                }
                toast('Agregado a la lista de compras');
              }}
            >
              <Icon name="cart" size={18} /> Agregar todo a compras
            </button>
          </div>
        </Section>
      )}

      {next.length > 0 && (
        <Section title="Próximos para probar">
          <div className="card px-4">
            {next.map((f) => (
              <button key={f.id} className="flex w-full items-center justify-between gap-3 border-b border-line py-3 text-left last:border-0" onClick={() => onFood(f)}>
                <span>
                  <span className="block font-medium">{f.name}</span>
                  <span className="block text-xs text-muted">{[f.iron && 'aporta hierro', f.allergen && `alérgeno: ${f.allergen}`].filter(Boolean).join(' · ') || f.group}</span>
                </span>
                <Icon name="right" size={18} className="text-muted" />
              </button>
            ))}
          </div>
        </Section>
      )}

      {tries.length > 0 && (
        <Section title="Últimas comidas">
          <div className="card px-4">
            {tries.slice(0, 8).map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-3 border-b border-line py-2.5 text-sm last:border-0">
                <span>
                  {FOOD.get(t.foodId)?.name || t.foodId} <span className="text-xs text-muted">· {shortDate(t.at)} {hhmm(t.at)}</span>
                </span>
                <Badge s={{ ...(data.sum[t.foodId] as FoodSummary), state: t.reaction !== 'ninguna' ? 'reacción' : t.verdict }} />
              </div>
            ))}
          </div>
        </Section>
      )}

      <Section title="Ajustes de comidas">
        <div className="card space-y-3 p-4 text-sm">
          <label className="flex items-center justify-between gap-3">
            <span>Aviso de la comida</span>
            <input type="time" className="field w-32" value={settings.reminder} onChange={(e) => s.put('feeding/settings', { ...settings, reminder: e.target.value })} />
          </label>
          <div className="flex items-center justify-between gap-3">
            <span>Comidas por día en el plan</span>
            <div className="flex gap-1">
              {[1, 2].map((n) => (
                <button key={n} className="chip" aria-pressed={settings.meals === n} onClick={() => s.put('feeding/settings', { ...settings, meals: n })}>
                  {n}
                </button>
              ))}
            </div>
          </div>
          <p className="text-xs text-muted">El aviso pregunta si ya comió y qué toca probar. Se activa o desactiva en Ajustes → Notificaciones.</p>
        </div>
      </Section>
    </>
  );
}

// ---------------------------------------------------------------------------
const GROUPS = [...new Set(FOODS.map((f) => f.group))];

function FoodList({ data, onFood }: { data: Data; onFood: (f: FoodT) => void }) {
  const [q, setQ] = useState('');
  const [g, setG] = useState<string>('todos');
  const [st, setSt] = useState<string>('todos');
  const list = FOODS.filter((f) => (g === 'todos' || f.group === g) && (st === 'todos' || (data.sum[f.id]?.state || 'sin probar') === st) && f.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <input className="field mt-5" placeholder="Buscar alimento" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="scroll-x mt-3 flex gap-2">
        {['todos', ...GROUPS].map((x) => (
          <button key={x} className="chip whitespace-nowrap" aria-pressed={g === x} onClick={() => setG(x)}>
            {x === 'todos' ? 'Todos' : x.charAt(0).toUpperCase() + x.slice(1)}
          </button>
        ))}
      </div>
      <div className="scroll-x mt-2 flex gap-2">
        {['todos', 'sin probar', 'le gustó', 'más o menos', 'no le gustó', 'reacción'].map((x) => (
          <button key={x} className="chip whitespace-nowrap text-[13px]" aria-pressed={st === x} onClick={() => setSt(x)}>
            {x === 'todos' ? 'Cualquier estado' : x.charAt(0).toUpperCase() + x.slice(1)}
          </button>
        ))}
      </div>
      <div className="card mt-4 px-4">
        {list.map((f) => (
          <button key={f.id} className="flex w-full items-center justify-between gap-3 border-b border-line py-3 text-left last:border-0" onClick={() => onFood(f)}>
            <span className="min-w-0">
              <span className="block font-medium">{f.name}</span>
              <span className="block truncate text-xs text-muted">
                {[f.iron && 'hierro', f.allergen && `alérgeno: ${f.allergen}`, data.pantry[f.id] && 'en casa', data.sum[f.id] && `${data.sum[f.id].tries} ${data.sum[f.id].tries === 1 ? 'vez' : 'veces'}`].filter(Boolean).join(' · ') || f.group}
              </span>
            </span>
            <Badge s={data.sum[f.id]} />
          </button>
        ))}
        {!list.length && <p className="py-6 text-center text-sm text-muted">No hay alimentos con ese filtro.</p>}
      </div>
    </>
  );
}

function FoodSheet({ food, data, onClose, onLog }: { food: FoodT | null; data: Data; onClose: () => void; onLog: (id: string) => void }) {
  const s = useStore();
  if (!food) return null;
  const hist = data.tries.filter((t) => t.foodId === food.id);
  const have = !!data.pantry[food.id];
  return (
    <Sheet open={!!food} onClose={onClose} title={food.name}>
      <div className="flex flex-wrap gap-2">
        <Badge s={data.sum[food.id]} />
        {food.iron && <span className="rounded-full bg-sage-soft px-2 py-0.5 text-[11px] text-forest">Aporta hierro</span>}
        {food.allergen && <span className="rounded-full bg-terra-soft px-2 py-0.5 text-[11px] text-terra-ink">Alérgeno: {food.allergen}</span>}
        <span className="rounded-full bg-sand px-2 py-0.5 text-[11px]">Desde los {food.fromMonths} meses</span>
      </div>
      <p className="eyebrow mt-4">Cómo ofrecerlo</p>
      <p className="mt-1">{food.prepare}</p>
      {food.choking && (
        <p className="mt-3 flex gap-2 rounded-2xl bg-terra-soft p-3 text-sm text-terra-ink">
          <Icon name="alert" size={18} className="mt-0.5 shrink-0" /> {food.choking}
        </p>
      )}
      {food.allergen && <p className="mt-3 rounded-2xl bg-sand p-3 text-sm">Ofrecelo temprano en el día, sin otro alimento nuevo, y observá las horas siguientes. Si lo tolera, conviene seguir ofreciéndolo seguido.</p>}
      {food.tip && <p className="mt-3 text-sm text-muted">{food.tip}</p>}
      <label className="mt-4 flex min-h-11 items-center justify-between gap-3">
        <span>Lo tenemos en casa</span>
        <input type="checkbox" className="h-5 w-5 accent-[var(--forest)]" checked={have} onChange={(e) => s.put(`pantry/${food.id}`, { have: e.target.checked })} />
      </label>
      <button className="btn btn-primary mt-3 w-full" onClick={() => onLog(food.id)}>
        Anotar que lo probó
      </button>
      {hist.length > 0 && (
        <>
          <p className="eyebrow mt-5">Historial</p>
          <ul className="mt-1 space-y-1 text-sm">
            {hist.map((t) => (
              <li key={t.id}>
                {shortDate(t.at)} {hhmm(t.at)} · {t.verdict}
                {t.reaction !== 'ninguna' ? ` · reacción ${t.reaction === 'leve' ? 'leve' : 'para consultar'}` : ''}
                {t.notes ? ` · ${t.notes}` : ''} <span className="text-muted">({s.name(t.by)})</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {RECIPES.some((r) => r.foods.includes(food.id)) && (
        <>
          <p className="eyebrow mt-5">Recetas con {food.name.toLowerCase()}</p>
          <p className="mt-1 text-sm">
            {RECIPES.filter((r) => r.foods.includes(food.id))
              .map((r) => r.title)
              .join(' · ')}
          </p>
        </>
      )}
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
function LogMeal({ open, init, data, onClose }: { open: boolean; init: { foodIds: string[]; plan?: { date: string; index: number } } | null; data: Data; onClose: () => void }) {
  const s = useStore();
  const [rows, setRows] = useState<{ foodId: string; verdict: Verdict; reaction: Reaction }[]>([]);
  const [when, setWhen] = useState('');
  const [notes, setNotes] = useState('');
  const [q, setQ] = useState('');
  const [alarm, setAlarm] = useState(false);
  useEffect(() => {
    if (!open || !init) return;
    setRows(init.foodIds.map((foodId) => ({ foodId, verdict: 'le gustó', reaction: 'ninguna' })));
    setWhen(toLocalInput(Date.now()));
    setNotes('');
    setQ('');
    setAlarm(false);
  }, [open, init]);
  const opts = q.trim() ? FOODS.filter((f) => f.name.toLowerCase().includes(q.trim().toLowerCase()) && !rows.some((r) => r.foodId === f.id)).slice(0, 6) : [];
  const save = async () => {
    if (!rows.length) return toast('Agregá al menos un alimento');
    const at = fromLocalInput(when);
    if (!Number.isFinite(at) || at > Date.now() + 60_000) return toast('Revisá la hora');
    for (const r of rows) {
      const id = newId();
      await s.put(`foodTries/${id}`, { id, foodId: r.foodId, at, verdict: r.verdict, reaction: r.reaction, notes: notes.trim() || undefined, by: s.me });
    }
    // también queda en la línea de tiempo del día
    await s.saveEvent({ kind: 'solids', start: at, end: at, notes: rows.map((r) => `${FOOD.get(r.foodId)?.name} (${r.verdict})`).join(', ') + (notes.trim() ? ` · ${notes.trim()}` : '') });
    if (init?.plan) {
      const p = data.plans.find((x) => x.id === init.plan!.date);
      if (p) await s.put(`mealPlan/${p.id}`, { ...p, id: undefined, items: p.items.map((it, i) => (i === init.plan!.index ? { ...it, done: true } : it)) });
    }
    if (rows.some((r) => r.reaction === 'consultar')) setAlarm(true);
    else {
      toast('Comida anotada');
      onClose();
    }
  };
  return (
    <Sheet open={open} onClose={onClose} title="¿Qué comió?">
      {alarm ? (
        <div>
          <p className="rounded-2xl bg-terra-soft p-4 text-terra-ink">
            Anotamos la reacción. <strong>Si tiene dificultad para respirar, hinchazón de labios, cara o lengua, vómitos repetidos o está muy decaída, llamá al 911.</strong> Si es algo leve, consultá al pediatra antes de volver a ofrecer ese alimento.
          </p>
          <button className="btn btn-primary mt-4 w-full" onClick={onClose}>
            Entendido
          </button>
        </div>
      ) : (
        <>
          <label className="block">
            <span className="eyebrow">Cuándo</span>
            <input type="datetime-local" className="field mt-1" value={when} onChange={(e) => setWhen(e.target.value)} />
          </label>
          <div className="mt-4 space-y-3">
            {rows.map((r, i) => (
              <div key={r.foodId} className="card p-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{FOOD.get(r.foodId)?.name}</span>
                  <button className="grid h-9 w-9 place-items-center text-muted" aria-label="Quitar" onClick={() => setRows(rows.filter((_, j) => j !== i))}>
                    <Icon name="x" size={16} />
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {VERDICTS.map((v) => (
                    <button key={v} className="chip text-[13px]" aria-pressed={r.verdict === v} onClick={() => setRows(rows.map((x, j) => (j === i ? { ...x, verdict: v } : x)))}>
                      {v === 'le gustó' ? '😋 Le gustó' : v === 'más o menos' ? '😐 Más o menos' : '🙅 No le gustó'}
                    </button>
                  ))}
                </div>
                <select className="field mt-2 text-sm" value={r.reaction} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, reaction: e.target.value as Reaction } : x)))}>
                  {REACTIONS.map((x) => (
                    <option key={x.v} value={x.v}>
                      {x.label}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <input className="field mt-3" placeholder="Agregar alimento (buscar)" value={q} onChange={(e) => setQ(e.target.value)} />
          {opts.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {opts.map((f) => (
                <button
                  key={f.id}
                  className="chip"
                  onClick={() => {
                    setRows([...rows, { foodId: f.id, verdict: 'le gustó', reaction: 'ninguna' }]);
                    setQ('');
                  }}
                >
                  + {f.name}
                </button>
              ))}
            </div>
          )}
          <label className="mt-3 block">
            <span className="eyebrow">Notas (opcional)</span>
            <input className="field mt-1" value={notes} placeholder="Cuánto comió, textura, cómo lo preparamos…" onChange={(e) => setNotes(e.target.value)} />
          </label>
          <button className="btn btn-primary mt-5 w-full" onClick={save}>
            Guardar
          </button>
          <p className="mt-2 text-xs text-muted">Si algo no le gustó, es normal: se puede volver a ofrecer otro día, sin forzar.</p>
        </>
      )}
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
function Recipes({ data, onLog }: { data: Data; onLog: (x: { foodIds: string[] }) => void }) {
  const s = useStore();
  const months = s.family?.birth ? ageOf(s.family.birth).months : 6;
  const list = recipesFor(RECIPES, data.sum, months, FATS);
  const [open, setOpen] = useState<Recipe | null>(null);
  return (
    <>
      <p className="mt-5 text-sm text-muted">Primero aparecen las que podés hacer con lo que ya probó. Sin sal, sin azúcar y sin miel.</p>
      <div className="mt-3 space-y-2">
        {list.map(({ r, missing }) => {
          const buy = r.foods.filter((f) => !data.pantry[f]);
          return (
            <button key={r.id} className="card w-full p-4 text-left" onClick={() => setOpen(r)}>
              <span className="block font-semibold">{r.title}</span>
              <span className="block text-xs text-muted">
                {r.minutes} min · desde {r.fromMonths} meses · {r.texture}
              </span>
              <span className="mt-1 block text-xs">
                {missing.length ? <span className="text-terra-ink">Sin probar: {missing.map((m) => FOOD.get(m)?.name).join(', ')}</span> : <span className="text-forest">Ya probó todo</span>}
                {buy.length ? <span className="text-muted"> · faltan {buy.length} en casa</span> : <span className="text-forest"> · tenés todo</span>}
              </span>
            </button>
          );
        })}
      </div>
      {open && (
        <Sheet open onClose={() => setOpen(null)} title={open.title}>
          <p className="text-sm text-muted">
            {open.minutes} min · {open.texture}
          </p>
          <p className="eyebrow mt-4">Ingredientes</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {open.ingredients.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
          <p className="eyebrow mt-4">En casa</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {open.foods.map((f) => (
              <button key={f} className="chip" aria-pressed={!!data.pantry[f]} onClick={() => s.put(`pantry/${f}`, { have: !data.pantry[f] })}>
                {data.pantry[f] ? '✓ ' : ''}
                {FOOD.get(f)?.name}
              </button>
            ))}
          </div>
          <p className="eyebrow mt-4">Pasos</p>
          <ol className="mt-1 list-decimal space-y-1.5 pl-5">
            {open.steps.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ol>
          {open.note && <p className="mt-3 rounded-2xl bg-sand p-3 text-sm">{open.note}</p>}
          <div className="mt-5 flex gap-2">
            <button
              className="btn btn-soft flex-1"
              onClick={async () => {
                const inList = new Set(data.shopping.filter((x) => !x.done && x.foodId).map((x) => x.foodId));
                const add = open.foods.filter((f) => !data.pantry[f] && !inList.has(f));
                for (const f of add) {
                  const id = newId();
                  await s.put(`shopping/${id}`, { id, text: FOOD.get(f)!.name, foodId: f, done: false, createdAt: Date.now() });
                }
                toast(add.length ? `Agregado a compras: ${add.length}` : 'Ya tenés todo o está en la lista');
              }}
            >
              <Icon name="cart" size={18} /> Lo que falta
            </button>
            <button
              className="btn btn-primary flex-1"
              onClick={() => {
                const ids = open.foods;
                setOpen(null);
                onLog({ foodIds: ids });
              }}
            >
              La comió hoy
            </button>
          </div>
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
  return (
    <>
      <div className="mt-5 flex gap-2">
        <input className="field flex-1" placeholder="Agregar a la lista" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button className="btn btn-primary" onClick={add} aria-label="Agregar">
          <Icon name="plus" size={18} />
        </button>
      </div>
      <div className="mt-4">
        {pending.length ? (
          <div className="card px-4">
            {pending.map((x) => (
              <button key={x.id} className="flex w-full items-center gap-3 border-b border-line py-3 text-left last:border-0" onClick={() => toggle(x)}>
                <span className="h-6 w-6 shrink-0 rounded-lg border border-line bg-card" />
                {x.text}
              </button>
            ))}
          </div>
        ) : (
          <Empty icon="cart" title="La lista está vacía" text="Desde el plan o las recetas podés agregar lo que falta en casa." />
        )}
      </div>
      {done.length > 0 && (
        <Section
          title="Comprado"
          action={
            <button
              className="text-sm text-forest"
              onClick={async () => {
                for (const x of done) await s.remove(`shopping/${x.id}`);
              }}
            >
              Vaciar
            </button>
          }
        >
          <div className="card px-4">
            {done.map((x) => (
              <button key={x.id} className="flex w-full items-center gap-3 border-b border-line py-3 text-left text-muted line-through last:border-0" onClick={() => toggle(x)}>
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-forest text-on-forest">
                  <Icon name="check" size={14} />
                </span>
                {x.text}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">Al tachar un alimento, queda marcado como "en casa".</p>
        </Section>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
function Guide() {
  return (
    <>
      <div className="card mt-5 p-5">
        <h2 className="text-lg font-semibold">{INTRO_PLAN.title}</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm">
          {INTRO_PLAN.points.map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ul>
      </div>
      <div className="mt-3 space-y-2">
        {FEEDING_GUIDES.map((g) => (
          <details key={g.id} className="card p-4">
            <summary className="min-h-11 cursor-pointer py-2 font-semibold">{g.title}</summary>
            <p className="text-sm text-muted">{g.summary}</p>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm">
              {g.points.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
            {g.sources.length > 0 && (
              <p className="mt-3 text-xs text-muted">
                Fuentes:{' '}
                {g.sources.map((x, i) => (
                  <span key={i}>
                    {i > 0 && ' · '}
                    {x.url.startsWith('https://') ? (
                      <a href={x.url} target="_blank" rel="noreferrer" className="underline">
                        {x.label}
                      </a>
                    ) : (
                      x.label
                    )}
                  </span>
                ))}
              </p>
            )}
          </details>
        ))}
      </div>
      <Section title="Todas las fuentes">
        <ul className="card space-y-1.5 p-4 text-xs">
          {FOOD_SOURCES.map((x, i) => (
            <li key={i}>
              {x.url.startsWith('https://') ? (
                <a href={x.url} target="_blank" rel="noreferrer" className="underline">
                  {x.label}
                </a>
              ) : (
                x.label
              )}
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}
