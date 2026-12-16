import { useEffect, useState } from 'react';
import { useStore } from '../lib/store';
import { PROGRAM, STAGES } from '../content/program';
import { articleBySlug } from '../content/articles';
import { Check, Confirm, Empty, Icon, Section, Sheet, toast } from '../components/ui';
import { todayKey, shortDate, hhmm, addDays, dayStart, DAY } from '../lib/time';
import { newId } from '../lib/backend';
import type { Routine, Shift, Task } from '../lib/model';
import { KIND_LABEL, asList, asText } from '../lib/model';
import { live, nightStartingOn, endOf } from '../lib/sleep';
import { go } from '../App';
import { EVIDENCE_LABEL, openArticle } from './Library';

type Tab = 'programa' | 'rutinas' | 'familia';

export function Plan() {
  const [tab, setTab] = useState<Tab>(() => (sessionStorage.getItem('nn-plan-tab') as Tab) || 'programa');
  useEffect(() => {
    try {
      sessionStorage.setItem('nn-plan-tab', tab);
    } catch {
      /* opcional */
    }
  }, [tab]);
  return (
    <div>
      <header className="pt-4">
        <h1 className="font-serif text-[38px] leading-none text-forest">Mi plan</h1>
        <div className="mt-4 flex gap-1 rounded-full bg-sand p-1 text-sm">
          {(
            [
              ['programa', 'Programa'],
              ['rutinas', 'Rutinas'],
              ['familia', 'En equipo'],
            ] as const
          ).map(([k, l]) => (
            <button key={k} className={`min-h-10 flex-1 rounded-full ${tab === k ? 'bg-card font-semibold' : ''}`} onClick={() => setTab(k)}>
              {l}
            </button>
          ))}
        </div>
      </header>
      {tab === 'programa' && <Program />}
      {tab === 'rutinas' && <Routines />}
      {tab === 'familia' && <Team />}
    </div>
  );
}

// ---------------------------------------------------------------------------
function Program() {
  const s = useStore();
  const p = s.program || { startDate: null, status: 'sin-empezar' as const, currentDay: 1, log: [] };
  const [view, setView] = useState(p.currentDay);
  const [pause, setPause] = useState(false);
  const [reason, setReason] = useState('');
  useEffect(() => setView(p.currentDay), [p.currentDay]);
  const d = PROGRAM.find((x) => x.day === view)!;
  const prog = s.days[String(view)] || { checks: {}, updatedAt: 0, updatedBy: '' };
  const stage = STAGES.find((x) => x.n === d.stage)!;
  const who = s.me || '';
  const logIt = (what: string) => [...(p.log || []), { at: Date.now(), by: who, what }].slice(-60);

  const start = () => s.setProgram({ ...p, startDate: todayKey(), status: 'activo', currentDay: 1, log: logIt('empezó el programa') });
  const decide = async (decision: 'avanzar' | 'repetir' | 'pausar') => {
    await s.setDay(view, { decision, done: decision !== 'pausar' ? true : prog.done });
    if (decision === 'avanzar') {
      if (view >= 21) {
        await s.setProgram({ ...p, status: 'completo', log: logIt('completó el día 21') });
        toast('Programa completado. Pueden repasar o extender cualquier etapa.');
      } else {
        await s.setProgram({ ...p, status: 'activo', currentDay: view + 1, log: logIt(`avanzó al día ${view + 1}`) });
        toast(`Día ${view + 1} disponible`);
      }
    } else if (decision === 'repetir') {
      await s.setProgram({ ...p, currentDay: view, status: 'activo', log: logIt(`repite el día ${view}`) });
      toast('Repiten este día. No hay apuro.');
    } else setPause(true);
  };

  return (
    <div>
      <p className="mt-4 flex gap-2 rounded-2xl bg-terra-soft p-3 text-sm text-terra-ink">
        <Icon name="heart" size={18} className="shrink-0" />
        Si está enfermo, con dolor o con algún malestar, pausen el programa y prioricen su bienestar. Ante cualquier duda, consulten al pediatra.
      </p>

      {p.status === 'sin-empezar' && (
        <div className="card mt-5 p-5">
          <p className="font-serif text-2xl text-forest">21 días, a su ritmo</p>
          <p className="mt-2 text-sm text-muted">
            Tres etapas de una semana cada una. Pueden pausar, repetir o extender cualquier día. No hay cuenta regresiva ni metas de "dormir toda la noche": el objetivo es entender, acompañar y sumar cambios pequeños que el bebé tolere bien.
          </p>
          <button className="btn btn-primary mt-4 w-full" onClick={start}>
            Empezar por el día 1
          </button>
        </div>
      )}
      {p.status === 'pausado' && (
        <div className="card mt-5 p-5">
          <p className="font-semibold">Programa en pausa</p>
          {p.pauseReason && <p className="mt-1 text-sm text-muted">Motivo: {p.pauseReason}</p>}
          <button className="btn btn-primary mt-4 w-full" onClick={() => s.setProgram({ ...p, status: 'activo', log: logIt('retomó el programa') })}>
            Retomar en el día {p.currentDay}
          </button>
        </div>
      )}
      {p.status === 'completo' && (
        <div className="card mt-5 p-5">
          <p className="font-semibold">Completaron los 21 días</p>
          <p className="mt-1 text-sm text-muted">Pueden repasar cualquier día, o extender una etapa volviendo a su primer día.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {STAGES.map((st) => (
              <button key={st.n} className="chip" onClick={() => s.setProgram({ ...p, status: 'activo', currentDay: (st.n - 1) * 7 + 1, log: logIt(`extendió la etapa ${st.n}`) })}>
                Repetir etapa {st.n}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* mapa de días */}
      <div className="mt-6 space-y-4">
        {STAGES.map((st) => (
          <div key={st.n}>
            <p className="eyebrow">
              Etapa {st.n} · {st.title}
            </p>
            <div className="mt-2 grid grid-cols-7 gap-1.5">
              {PROGRAM.filter((x) => x.stage === st.n).map((x) => {
                const dp = s.days[String(x.day)];
                const cur = p.status !== 'sin-empezar' && x.day === p.currentDay;
                return (
                  <button
                    key={x.day}
                    onClick={() => setView(x.day)}
                    className={`grid aspect-square place-items-center rounded-2xl text-sm font-semibold ${view === x.day ? 'ring-2 ring-forest' : ''} ${dp?.done ? 'bg-forest text-on-forest' : cur ? 'bg-lav text-lav-ink' : 'bg-card border border-line'}`}
                    aria-label={`Día ${x.day}${dp?.done ? ', realizado' : ''}${cur ? ', día actual' : ''}`}
                  >
                    {x.day}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* detalle del día */}
      <article className="card mt-6 p-5">
        <p className="eyebrow">
          Día {d.day} · Etapa {d.stage}: {stage.title}
        </p>
        <h2 className="mt-1 font-serif text-[30px] leading-tight text-forest">{d.title}</h2>
        <p className="mt-2 font-medium">{d.goal}</p>
        <span className="mt-2 inline-block rounded-full bg-sand px-2.5 py-1 text-xs">{EVIDENCE_LABEL[d.evidence]}</span>

        <div className="prose-nn mt-4">
          {d.explanation.split('\n\n').map((t, i) => (
            <p key={i}>{t}</p>
          ))}
        </div>
        <Block title="Por qué">{<p>{d.rationale}</p>}</Block>
        <Block title="Paso a paso">
          <ol className="list-decimal space-y-1.5 pl-5">
            {d.steps.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ol>
        </Block>
        <Block title="Un ejemplo">
          <p className="rounded-2xl bg-sage-soft p-3 text-forest">{d.example}</p>
        </Block>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <List title="Qué puede hacer mamá" items={d.mama} tone="bg-terra-soft" />
          <List title="Qué puede hacer papá" items={d.papa} tone="bg-lav" />
          <List title="Qué observar" items={d.observe} tone="bg-sand" />
          <List title="Qué evitar" items={d.avoid} tone="bg-sand" />
        </div>

        <Block title="Hoy hicimos">
          {d.checklist.map((c, i) => (
            <Check key={i} checked={!!prog.checks?.[i]} label={c} onChange={() => s.setDay(view, { checks: { ...prog.checks, [i]: !prog.checks?.[i] } })} />
          ))}
        </Block>
        <DayNotes day={view} />
        <Block title="Cuándo avanzar, repetir o pausar">
          <p>{d.advance}</p>
        </Block>

        {d.articles && d.articles.length > 0 && (
          <Block title="Para leer más">
            <div className="flex flex-wrap gap-2">
              {d.articles.map((sl) => {
                const a = articleBySlug(sl);
                return a ? (
                  <button key={sl} className="chip" onClick={() => openArticle(sl)}>
                    {a.title}
                  </button>
                ) : null;
              })}
            </div>
          </Block>
        )}

        {p.status === 'activo' && view === p.currentDay && (
          <div className="mt-6 grid gap-2 sm:grid-cols-3">
            <button className="btn btn-primary" onClick={() => decide('avanzar')}>
              <Icon name="check" size={18} /> {view >= 21 ? 'Cerrar el programa' : 'Avanzar'}
            </button>
            <button className="btn btn-soft" onClick={() => decide('repetir')}>
              <Icon name="repeat" size={18} /> Repetir el día
            </button>
            <button className="btn btn-ghost" onClick={() => decide('pausar')}>
              <Icon name="pause" size={18} /> Pausar
            </button>
          </div>
        )}
        {prog.decision && <p className="mt-3 text-xs text-muted">Decisión registrada: {prog.decision}.</p>}
      </article>

      {p.log?.length > 0 && (
        <details className="mt-4 text-sm text-muted">
          <summary className="min-h-11 cursor-pointer py-2">Historial del programa</summary>
          <ul className="space-y-1">
            {[...p.log].reverse().map((l, i) => (
              <li key={i}>
                {shortDate(l.at)} · {s.name(l.by)} {l.what}
              </li>
            ))}
          </ul>
        </details>
      )}

      <Sheet open={pause} onClose={() => setPause(false)} title="Pausar el programa">
        <p className="text-muted">Pausar es una buena decisión cuando el bebé está enfermo, con dientes, en un viaje o cuando ustedes necesitan un respiro.</p>
        <textarea className="field mt-4 min-h-[80px]" placeholder="Motivo (opcional)" value={reason} onChange={(e) => setReason(e.target.value)} />
        <button
          className="btn btn-primary mt-4 w-full"
          onClick={async () => {
            await s.setProgram({ ...p, status: 'pausado', pauseReason: reason.trim() || undefined, log: logIt('pausó el programa') });
            setPause(false);
            toast('Programa en pausa');
          }}
        >
          Pausar
        </button>
      </Sheet>
    </div>
  );
}

function DayNotes({ day }: { day: number }) {
  const s = useStore();
  const prog = s.days[String(day)];
  const [result, setResult] = useState(prog?.result || '');
  const [refl, setRefl] = useState(prog?.reflection || '');
  useEffect(() => {
    setResult(s.days[String(day)]?.result || '');
    setRefl(s.days[String(day)]?.reflection || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day]);
  const dirty = result !== (prog?.result || '') || refl !== (prog?.reflection || '');
  return (
    <Block title="Resultados y reflexión">
      <label className="block">
        <span className="eyebrow">¿Qué pasó? ¿Cómo respondió?</span>
        <textarea className="field mt-1 min-h-[72px]" value={result} onChange={(e) => setResult(e.target.value)} maxLength={2000} />
      </label>
      <label className="mt-3 block">
        <span className="eyebrow">Reflexión del día: ¿cómo nos sentimos?</span>
        <textarea className="field mt-1 min-h-[72px]" value={refl} onChange={(e) => setRefl(e.target.value)} maxLength={2000} />
      </label>
      {dirty && (
        <button
          className="btn btn-soft mt-3"
          onClick={async () => {
            await s.setDay(day, { result, reflection: refl });
            toast('Guardado');
          }}
        >
          Guardar notas
        </button>
      )}
      {prog?.updatedBy && prog.updatedAt > 0 && <p className="mt-2 text-xs text-muted">Última edición: {s.name(prog.updatedBy)}, {shortDate(prog.updatedAt)} {hhmm(prog.updatedAt)}</p>}
    </Block>
  );
}

const Block = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="mt-5">
    <h3 className="mb-2 font-semibold">{title}</h3>
    {children}
  </section>
);
const List = ({ title, items, tone }: { title: string; items: string[]; tone: string }) => (
  <div className={`rounded-2xl p-4 ${tone}`}>
    <p className="mb-1.5 text-sm font-semibold">{title}</p>
    <ul className="list-disc space-y-1 pl-4 text-sm">
      {items.map((x) => (
        <li key={x}>{x}</li>
      ))}
    </ul>
  </div>
);

// ---------------------------------------------------------------------------
function Routines() {
  const s = useStore();
  const [edit, setEdit] = useState<Routine | null>(null);
  const today = todayKey();
  return (
    <div className="mt-5 space-y-4">
      <p className="text-sm text-muted">Una rutina predecible, en el mismo orden y sin apuro, es una de las señales de sueño con mejor respaldo. Ajústenla a lo que su bebé necesita cada día.</p>
      {s.routines.length === 0 && <Empty icon="plan" title="Sin rutinas" text="Creen la primera secuencia para la noche o la siesta." />}
      {s.routines.map((r) => {
        const run = s.runs[`${today}__${r.id}`];
        const done = r.steps.filter((x) => run?.checked?.[x.id]).length;
        return (
          <div key={r.id} className="card p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="eyebrow">{r.kind === 'noche' ? 'Noche' : 'Siesta'} · hoy {done}/{r.steps.length}</p>
                <p className="text-lg font-semibold">{r.name}</p>
              </div>
              <button className="grid h-11 w-11 place-items-center rounded-full text-muted" onClick={() => setEdit(structuredClone(r))} aria-label={`Editar ${r.name}`}>
                <Icon name="edit" size={20} />
              </button>
            </div>
            <div className="mt-2">
              {r.steps.map((x) => (
                <Check key={x.id} checked={!!run?.checked?.[x.id]} label={x.text} onChange={() => s.toggleRun(r.id, x.id)} />
              ))}
            </div>
            {run?.by && <p className="mt-1 text-xs text-muted">Hoy la marcó: {s.name(run.by)}</p>}
          </div>
        );
      })}
      <button className="btn btn-soft w-full" onClick={() => setEdit({ id: newId(), name: 'Nueva rutina', kind: 'noche', steps: [], order: s.routines.length, updatedAt: Date.now() })}>
        <Icon name="plus" size={18} /> Nueva rutina
      </button>
      <RoutineEditor r={edit} onClose={() => setEdit(null)} />
    </div>
  );
}

function RoutineEditor({ r, onClose }: { r: Routine | null; onClose: () => void }) {
  const s = useStore();
  const [x, setX] = useState<Routine | null>(r);
  const [txt, setTxt] = useState('');
  const [del, setDel] = useState(false);
  useEffect(() => setX(r), [r]);
  if (!x) return null;
  const move = (i: number, d: number) => {
    const st = [...x.steps];
    const j = i + d;
    if (j < 0 || j >= st.length) return;
    [st[i], st[j]] = [st[j], st[i]];
    setX({ ...x, steps: st });
  };
  return (
    <Sheet open={!!r} onClose={onClose} title="Editar rutina">
      <label className="block">
        <span className="eyebrow">Nombre</span>
        <input className="field mt-1" value={x.name} onChange={(e) => setX({ ...x, name: e.target.value })} />
      </label>
      <div className="mt-3 flex gap-2">
        {(['noche', 'siesta'] as const).map((k) => (
          <button key={k} className="chip" aria-pressed={x.kind === k} onClick={() => setX({ ...x, kind: k })}>
            {k === 'noche' ? 'Noche' : 'Siesta'}
          </button>
        ))}
      </div>
      <p className="eyebrow mt-5">Pasos</p>
      <ul className="mt-2 space-y-2">
        {x.steps.map((st, i) => (
          <li key={st.id} className="flex items-center gap-1">
            <input className="field flex-1" value={st.text} onChange={(e) => setX({ ...x, steps: x.steps.map((y) => (y.id === st.id ? { ...y, text: e.target.value } : y)) })} aria-label={`Paso ${i + 1}`} />
            <button className="grid h-11 w-9 place-items-center text-muted" onClick={() => move(i, -1)} aria-label="Subir">
              <Icon name="up" size={18} />
            </button>
            <button className="grid h-11 w-9 place-items-center text-muted" onClick={() => move(i, 1)} aria-label="Bajar">
              <Icon name="down" size={18} />
            </button>
            <button className="grid h-11 w-9 place-items-center text-muted" onClick={() => setX({ ...x, steps: x.steps.filter((y) => y.id !== st.id) })} aria-label="Eliminar paso">
              <Icon name="x" size={18} />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!txt.trim()) return;
          setX({ ...x, steps: [...x.steps, { id: newId(), text: txt.trim() }] });
          setTxt('');
        }}
      >
        <input className="field flex-1" value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="Agregar un paso" />
        <button className="btn btn-soft" type="submit">
          Agregar
        </button>
      </form>
      <div className="mt-6 flex gap-3">
        <button className="btn btn-ghost" onClick={() => setDel(true)} aria-label="Eliminar rutina">
          <Icon name="trash" size={18} />
        </button>
        <button
          className="btn btn-primary flex-1"
          onClick={async () => {
            if (!x.name.trim()) return toast('Poné un nombre a la rutina');
            await s.saveRoutine({ ...x, name: x.name.trim(), steps: x.steps.filter((y) => y.text.trim()) });
            toast('Rutina guardada');
            onClose();
          }}
        >
          Guardar
        </button>
      </div>
      <Confirm
        open={del}
        onClose={() => setDel(false)}
        title="¿Eliminar la rutina?"
        text="Se borra la rutina y sus pasos. Los registros de sueño no se tocan."
        ok="Eliminar"
        danger
        onOk={async () => {
          await s.deleteRoutine(x.id);
          onClose();
        }}
      />
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
const DAYS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];

function Team() {
  const s = useStore();
  const members = Object.entries(s.family?.members || {});
  const [shift, setShift] = useState<Shift | null>(null);
  const [task, setTask] = useState('');
  const [assignee, setAssignee] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const now = Date.now();
  const yesterday = addDays(todayKey(), -1);
  const n = nightStartingOn(s.events, yesterday) || nightStartingOn(s.events, todayKey());
  const nightEvents = n ? live(s.events).filter((e) => e.start >= n.start && e.start <= endOf(n, now) && e.kind !== 'night') : [];
  const byCare: Record<string, number> = {};
  for (const e of nightEvents) {
    const c = e.caregiver || e.by;
    byCare[c] = (byCare[c] || 0) + 1;
  }
  const dow = new Date(dayStart(todayKey()) + DAY / 2).getUTCDay();
  const todayShifts = s.shifts.filter((x) => x.days.includes(dow)).sort((a, b) => a.from.localeCompare(b.from));

  return (
    <div>
      <p className="mt-5 text-sm text-muted">Esto es para coordinar y repartir el descanso, no para competir. Cada noche cuenta igual, la haga quien la haga.</p>

      <Section title="Resumen de la última noche">
        {!n ? (
          <Empty title="Todavía no hay una noche registrada" text="Cuando registren un sueño nocturno, acá verán qué pasó y quién acompañó." />
        ) : (
          <div className="card p-4 text-sm">
            <p>
              Desde las <strong>{hhmm(n.start)}</strong> hasta {n.end ? <strong>{hhmm(n.end)}</strong> : 'ahora'}.
            </p>
            {nightEvents.length === 0 ? (
              <p className="mt-2 text-muted">Sin despertares ni tomas registradas.</p>
            ) : (
              <ul className="mt-2 space-y-1">
                {nightEvents.map((e) => (
                  <li key={e.id}>
                    <span className="tabular-nums text-muted">{hhmm(e.start)}</span> · {KIND_LABEL[e.kind]}
                    {asList(e.settle).length ? ` (${asText(e.settle).toLowerCase()})` : ''} · {e.kind === 'handoff' && e.to ? `${s.name(e.caregiver)} → ${s.name(e.to)}` : s.name(e.caregiver || e.by)}
                  </li>
                ))}
              </ul>
            )}
            {Object.keys(byCare).length > 0 && (
              <p className="mt-3 text-muted">
                Acompañaron: {Object.entries(byCare)
                  .map(([k, v]) => `${s.name(k)} (${v})`)
                  .join(', ')}
              </p>
            )}
          </div>
        )}
      </Section>

      <Section title="Turnos" action={<button className="text-sm font-medium text-forest" onClick={() => setShift({ id: newId(), caregiver: s.me || '', from: '22:00', to: '02:00', days: [0, 1, 2, 3, 4, 5, 6] })}>Agregar</button>}>
        {s.shifts.length === 0 ? (
          <Empty icon="users" title="Sin turnos" text="Por ejemplo: papá de 22 a 2 y mamá de 2 a 7, para que cada uno tenga un tramo largo de descanso." />
        ) : (
          <div className="card px-4">
            {[...s.shifts]
              .sort((a, b) => a.from.localeCompare(b.from))
              .map((x) => (
                <button key={x.id} className="flex w-full items-center justify-between border-b border-line py-3 text-left last:border-0" onClick={() => setShift({ ...x })}>
                  <span>
                    <span className="font-medium">{s.name(x.caregiver)}</span>
                    <span className="block text-sm text-muted">{x.days.length === 7 ? 'Todos los días' : x.days.map((d) => DAYS[d]).join(' ')}</span>
                  </span>
                  <span className="tabular-nums">
                    {x.from}–{x.to}
                  </span>
                </button>
              ))}
          </div>
        )}
        {todayShifts.length > 0 && <p className="mt-2 text-xs text-muted">Hoy: {todayShifts.map((x) => `${s.name(x.caregiver)} ${x.from}–${x.to}`).join(' · ')}</p>}
        <button className="btn btn-soft mt-3 w-full" onClick={() => go('registro')}>
          <Icon name="swap" size={18} /> Registrar un relevo desde el botón +
        </button>
      </Section>

      <Section title="Tareas">
        <form
          className="flex flex-wrap gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!task.trim()) return;
            const t: Task = { id: newId(), title: task.trim().slice(0, 140), assignee, done: false, createdBy: s.me || '', createdAt: Date.now() };
            await s.saveTask(t);
            setTask('');
          }}
        >
          <input className="field flex-1" value={task} onChange={(e) => setTask(e.target.value)} placeholder="Ej.: preparar la ropa de la noche" />
          <button className="btn btn-primary" type="submit">
            Agregar
          </button>
          <div className="flex w-full flex-wrap gap-2">
            <span className="self-center text-xs text-muted">Para:</span>
            {members.map(([id, m]) => (
              <button type="button" key={id} className="chip" aria-pressed={assignee === id} onClick={() => setAssignee(assignee === id ? null : id)}>
                {m.nickname}
              </button>
            ))}
          </div>
        </form>
        {s.tasks.length > 0 && (
          <div className="card mt-3 px-4 py-1">
            {s.tasks.map((t) => (
              <div key={t.id} className="flex items-center gap-2">
                <div className="flex-1">
                  <Check checked={t.done} onChange={() => s.saveTask({ ...t, done: !t.done })} label={t.title} sub={t.assignee ? `Para ${s.name(t.assignee)}` : 'Sin asignar'} />
                </div>
                <button className="grid h-11 w-9 place-items-center text-muted" onClick={() => s.deleteTask(t.id)} aria-label="Eliminar tarea">
                  <Icon name="x" size={18} />
                </button>
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title="Notas compartidas">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!note.trim()) return;
            await s.saveNote({ id: newId(), text: note.trim().slice(0, 1500), by: s.me || '', at: Date.now() });
            setNote('');
          }}
        >
          <textarea className="field min-h-[72px]" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Algo para que el otro sepa: cómo quedó, qué funcionó, qué preguntar al pediatra…" />
          <button className="btn btn-soft mt-2" type="submit">
            Dejar nota
          </button>
        </form>
        <div className="mt-3 space-y-2">
          {s.notes.map((x) => (
            <div key={x.id} className="card p-4">
              <p className="whitespace-pre-wrap text-sm">{x.text}</p>
              <div className="mt-2 flex items-center justify-between text-xs text-muted">
                <span>
                  {s.name(x.by)} · {shortDate(x.at)} {hhmm(x.at)}
                </span>
                <button className="min-h-9 px-2" onClick={() => s.deleteNote(x.id)}>
                  Borrar
                </button>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <ShiftEditor shift={shift} onClose={() => setShift(null)} />
    </div>
  );
}

function ShiftEditor({ shift, onClose }: { shift: Shift | null; onClose: () => void }) {
  const s = useStore();
  const [x, setX] = useState<Shift | null>(shift);
  useEffect(() => setX(shift), [shift]);
  if (!x) return null;
  const members = Object.entries(s.family?.members || {});
  const exists = s.shifts.some((y) => y.id === x.id);
  return (
    <Sheet open={!!shift} onClose={onClose} title="Turno de acompañamiento">
      <p className="eyebrow">Quién</p>
      <div className="mt-1 flex flex-wrap gap-2">
        {members.map(([id, m]) => (
          <button key={id} className="chip" aria-pressed={x.caregiver === id} onClick={() => setX({ ...x, caregiver: id })}>
            {m.nickname}
          </button>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <label>
          <span className="eyebrow">Desde</span>
          <input type="time" className="field mt-1" value={x.from} onChange={(e) => setX({ ...x, from: e.target.value })} />
        </label>
        <label>
          <span className="eyebrow">Hasta</span>
          <input type="time" className="field mt-1" value={x.to} onChange={(e) => setX({ ...x, to: e.target.value })} />
        </label>
      </div>
      <p className="eyebrow mt-4">Días</p>
      <div className="mt-1 flex gap-1.5">
        {DAYS.map((d, i) => (
          <button key={i} className="chip w-11 justify-center px-0" aria-pressed={x.days.includes(i)} onClick={() => setX({ ...x, days: x.days.includes(i) ? x.days.filter((y) => y !== i) : [...x.days, i].sort() })}>
            {d}
          </button>
        ))}
      </div>
      <div className="mt-6 flex gap-3">
        {exists && (
          <button
            className="btn btn-ghost"
            onClick={async () => {
              await s.deleteShift(x.id);
              onClose();
            }}
            aria-label="Eliminar turno"
          >
            <Icon name="trash" size={18} />
          </button>
        )}
        <button
          className="btn btn-primary flex-1"
          onClick={async () => {
            if (!x.caregiver || !x.days.length) return toast('Elegí quién y qué días');
            await s.saveShift(x);
            toast('Turno guardado');
            onClose();
          }}
        >
          Guardar
        </button>
      </div>
    </Sheet>
  );
}
