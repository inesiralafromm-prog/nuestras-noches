import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import { useCol } from '../lib/useCol';
import { newId } from '../lib/backend';
import { APPT_KIND, DEFAULT_MEDS, medsIcs, REMIND_OPTIONS, doseKey, medOn, type Appointment, type Growth, type Med, type MedDose } from '../lib/health';
import { addDays, dayStart, fromLocalInput, hhmm, longDate, shortDate, toLocalInput, todayKey, ageOf } from '../lib/time';
import { Confirm, Empty, Icon, Section, Sheet, toast, useNow } from '../components/ui';

type Tab = 'hoy' | 'consultas' | 'remedios' | 'crecimiento';

export function Health() {
  const [tab, setTab] = useState<Tab>(() => (sessionStorage.getItem('nn-salud-tab') as Tab) || 'hoy');
  useEffect(() => {
    try {
      sessionStorage.setItem('nn-salud-tab', tab);
    } catch {
      /* opcional */
    }
  }, [tab]);
  return (
    <div>
      <header className="pt-4">
        <h1 className="font-serif text-[38px] leading-none text-forest">Salud</h1>
        <div className="mt-4 flex gap-1 rounded-full bg-sand p-1 text-[13px]">
          {(
            [
              ['hoy', 'Hoy'],
              ['consultas', 'Consultas'],
              ['remedios', 'Remedios'],
              ['crecimiento', 'Crecimiento'],
            ] as const
          ).map(([k, l]) => (
            <button key={k} className={`min-h-10 flex-1 rounded-full ${tab === k ? 'bg-card font-semibold' : ''}`} onClick={() => setTab(k)}>
              {l}
            </button>
          ))}
        </div>
      </header>
      {tab === 'hoy' && <HealthToday onGo={setTab} />}
      {tab === 'consultas' && <Appointments />}
      {tab === 'remedios' && <Meds />}
      {tab === 'crecimiento' && <GrowthTab />}
      <p className="mt-10 text-center text-xs text-muted">
        Esta sección sirve para organizarse. Las dosis y tratamientos los indica siempre el pediatra.
        <br />
        Ante una urgencia: <strong>911</strong>.
      </p>
    </div>
  );
}

const byTime = (a: { at: number }, b: { at: number }) => a.at - b.at;

export function useMeds() {
  return useCol<Med>('meds', (a, b) => a.createdAt - b.createdAt);
}
export function useDoses() {
  return useCol<MedDose & { id: string }>('medDoses');
}

/** Lista de tomas de hoy (remedio × horario) con su estado */
export function useTodayDoses(date = todayKey()) {
  const meds = useMeds();
  const doses = useDoses();
  return useMemo(() => {
    const map = new Map(doses.map((d) => [d.id, d]));
    return meds
      .filter((m) => medOn(m, date))
      .flatMap((m) => m.times.map((t) => ({ med: m, time: t, key: doseKey(date, m.id, t), dose: map.get(doseKey(date, m.id, t)) })))
      .sort((a, b) => a.time.localeCompare(b.time));
  }, [meds, doses, date]);
}

export function DoseList({ compact = false }: { compact?: boolean }) {
  const s = useStore();
  const items = useTodayDoses();
  if (!items.length) return compact ? null : <Empty icon="drop" title="No hay remedios para hoy" text="Agregá las vitaminas o medicamentos que indicó el pediatra en la pestaña Remedios." />;
  return (
    <div className="card px-4">
      {items.map(({ med, time, key, dose }) => {
        const given = !!dose?.given;
        return (
          <button
            key={key}
            className="flex w-full items-center gap-3 border-b border-line py-3 text-left last:border-0"
            onClick={async () => {
              try {
                if (given) await s.remove(`medDoses/${key}`);
                else await s.put(`medDoses/${key}`, { given: true, at: Date.now(), by: s.me });
                toast(given ? 'Marcado como no dado' : `${med.name}: dado ✓`);
              } catch (e: any) {
                toast(e?.message || 'No se pudo guardar');
              }
            }}
          >
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full border ${given ? 'border-forest bg-forest text-on-forest' : 'border-line bg-card text-muted'}`}>
              <Icon name={given ? 'check' : 'drop'} size={18} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium">
                {med.name} · {med.dose}
              </span>
              <span className="block text-xs text-muted">{given ? `Lo dio ${s.name(dose!.by)} a las ${hhmm(dose!.at)}` : `Toca a las ${time}`}</span>
            </span>
            {!given && <span className="text-sm font-semibold text-forest">Dar</span>}
          </button>
        );
      })}
    </div>
  );
}

function HealthToday({ onGo }: { onGo: (t: Tab) => void }) {
  const appts = useCol<Appointment>('appointments', byTime);
  const now = useNow(60_000);
  const next = appts.filter((a) => !a.done && a.at > now - 2 * 3600_000).slice(0, 2);
  const meds = useMeds();
  return (
    <>
      <Section title="Remedios de hoy">
        <DoseList />
        {meds.length > 0 && <p className="mt-2 text-xs text-muted">Tocá para marcar que se lo dieron. Lo ven todos en el momento.</p>}
      </Section>
      <Section
        title="Próximas consultas"
        action={
          <button className="text-sm font-semibold text-forest" onClick={() => onGo('consultas')}>
            Ver todas
          </button>
        }
      >
        {next.length ? (
          <div className="space-y-2">
            {next.map((a) => (
              <ApptCard key={a.id} a={a} />
            ))}
          </div>
        ) : (
          <Empty icon="clock" title="Sin consultas agendadas" text="Agregá el próximo control para recibir un recordatorio." />
        )}
      </Section>
    </>
  );
}

function ApptCard({ a, onClick }: { a: Appointment; onClick?: () => void }) {
  return (
    <button className="card flex w-full items-start gap-3 p-4 text-left" onClick={onClick}>
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-lav text-lav-ink">
        <Icon name="heart" size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{a.title || APPT_KIND[a.kind]}</span>
        <span className="block text-sm">
          {longDate(a.at)} · {hhmm(a.at)}
        </span>
        {(a.professional || a.place) && <span className="block text-xs text-muted">{[a.professional, a.place].filter(Boolean).join(' · ')}</span>}
        {a.done && <span className="mt-1 inline-block rounded-full bg-sage-soft px-2 py-0.5 text-xs text-forest">Realizada</span>}
      </span>
    </button>
  );
}

// ---------------------------------------------------------------------------
function Appointments() {
  const appts = useCol<Appointment>('appointments', byTime);
  const now = useNow(60_000);
  const [edit, setEdit] = useState<Appointment | 'new' | null>(null);
  const up = appts.filter((a) => !a.done && a.at > now - 6 * 3600_000);
  const past = appts.filter((a) => a.done || a.at <= now - 6 * 3600_000).reverse();
  return (
    <>
      <button className="btn btn-primary mt-5 w-full" onClick={() => setEdit('new')}>
        <Icon name="plus" size={18} /> Agendar consulta
      </button>
      <Section title="Próximas">
        {up.length ? (
          <div className="space-y-2">
            {up.map((a) => (
              <ApptCard key={a.id} a={a} onClick={() => setEdit(a)} />
            ))}
          </div>
        ) : (
          <Empty icon="clock" title="Nada agendado" text="Cuando agendes una consulta, te llega un aviso antes." />
        )}
      </Section>
      {past.length > 0 && (
        <Section title="Historial">
          <div className="space-y-2">
            {past.map((a) => (
              <ApptCard key={a.id} a={a} onClick={() => setEdit(a)} />
            ))}
          </div>
        </Section>
      )}
      <ApptEditor open={!!edit} appt={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />
    </>
  );
}

function ApptEditor({ open, appt, onClose }: { open: boolean; appt: Appointment | null; onClose: () => void }) {
  const s = useStore();
  const [f, setF] = useState<Appointment | null>(null);
  const [when, setWhen] = useState('');
  const [del, setDel] = useState(false);
  useEffect(() => {
    if (!open) return;
    const base: Appointment = appt || {
      id: newId(),
      at: dayStart(addDays(todayKey(), 7)) + 10 * 3600_000,
      kind: 'control',
      title: '',
      remind: [24 * 60, 120],
      createdAt: Date.now(),
      createdBy: s.me || '',
    };
    setF(base);
    setWhen(toLocalInput(base.at));
  }, [open, appt, s.me]);
  if (!f) return null;
  const set = <K extends keyof Appointment>(k: K, v: Appointment[K]) => setF({ ...f, [k]: v });
  const past = fromLocalInput(when) < Date.now();
  const save = async () => {
    const at = fromLocalInput(when);
    if (!Number.isFinite(at)) return toast('Revisá la fecha y la hora');
    try {
      await s.put(`appointments/${f.id}`, { ...f, at, title: f.title.trim() || APPT_KIND[f.kind] });
      toast('Consulta guardada');
      onClose();
    } catch (e: any) {
      toast(e?.message || 'No se pudo guardar');
    }
  };
  return (
    <Sheet open={open} onClose={onClose} title={appt ? 'Consulta' : 'Agendar consulta'}>
      <p className="eyebrow mb-2">Tipo</p>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(APPT_KIND) as Appointment['kind'][]).map((k) => (
          <button key={k} className="chip" aria-pressed={f.kind === k} onClick={() => set('kind', k)}>
            {APPT_KIND[k]}
          </button>
        ))}
      </div>
      <label className="mt-4 block">
        <span className="eyebrow">Título (opcional)</span>
        <input className="field mt-1" value={f.title} placeholder={APPT_KIND[f.kind]} onChange={(e) => set('title', e.target.value)} />
      </label>
      <label className="mt-3 block">
        <span className="eyebrow">Fecha y hora</span>
        <input type="datetime-local" className="field mt-1" value={when} onChange={(e) => setWhen(e.target.value)} />
      </label>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <label>
          <span className="eyebrow">Profesional</span>
          <input className="field mt-1" value={f.professional || ''} onChange={(e) => set('professional', e.target.value)} />
        </label>
        <label>
          <span className="eyebrow">Lugar</span>
          <input className="field mt-1" value={f.place || ''} onChange={(e) => set('place', e.target.value)} />
        </label>
      </div>
      <label className="mt-3 block">
        <span className="eyebrow">Preguntas para llevar</span>
        <textarea className="field mt-1 min-h-[80px]" value={f.questions || ''} placeholder="Ej.: ¿seguimos con el hierro? ¿cómo vamos con las comidas?" onChange={(e) => set('questions', e.target.value)} />
      </label>
      <p className="eyebrow mb-1 mt-4">Recordatorios</p>
      {REMIND_OPTIONS.map((o) => (
        <label key={o.min} className="flex min-h-11 items-center justify-between gap-3 text-sm">
          {o.label}
          <input type="checkbox" className="h-5 w-5 accent-[var(--forest)]" checked={f.remind.includes(o.min)} onChange={(e) => set('remind', e.target.checked ? [...f.remind, o.min] : f.remind.filter((x) => x !== o.min))} />
        </label>
      ))}
      {(appt || past) && (
        <>
          <label className="mt-4 block">
            <span className="eyebrow">Qué dijeron / indicaciones</span>
            <textarea className="field mt-1 min-h-[100px]" value={f.summary || ''} onChange={(e) => set('summary', e.target.value)} />
          </label>
          <label className="mt-2 flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" className="h-5 w-5 accent-[var(--forest)]" checked={!!f.done} onChange={(e) => set('done', e.target.checked)} />
            Ya se hizo
          </label>
        </>
      )}
      <div className="mt-6 flex gap-3">
        {appt && (
          <button className="btn btn-ghost" aria-label="Eliminar" onClick={() => setDel(true)}>
            <Icon name="trash" size={18} />
          </button>
        )}
        <button className="btn btn-primary flex-1" onClick={save}>
          Guardar
        </button>
      </div>
      <Confirm
        open={del}
        onClose={() => setDel(false)}
        title="¿Eliminar esta consulta?"
        text="Se borra con sus notas y no se puede deshacer."
        ok="Eliminar"
        danger
        onOk={async () => {
          await s.remove(`appointments/${f.id}`);
          onClose();
        }}
      />
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
function Meds() {
  const s = useStore();
  const meds = useMeds();
  const doses = useDoses();
  const [edit, setEdit] = useState<Med | 'new' | null>(null);
  const today = todayKey();
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const given = new Set(doses.filter((d) => d.given).map((d) => d.id));
  return (
    <>
      <button className="btn btn-primary mt-5 w-full" onClick={() => setEdit('new')}>
        <Icon name="plus" size={18} /> Agregar vitamina o medicamento
      </button>
      {meds.length === 0 && (
        <div className="mt-4">
          <Empty icon="drop" title="Todavía no hay remedios" text="Podés cargar los que toma hoy: vitamina D (8 gotas) y hierro (1 ml), una vez por día." />
          <button
            className="btn btn-soft mt-3 w-full"
            onClick={async () => {
              for (const m of DEFAULT_MEDS(today)) {
                const id = newId();
                await s.put(`meds/${id}`, { ...m, id });
              }
              toast('Cargados: vitamina D y hierro. Revisá el horario.');
            }}
          >
            Cargar vitamina D y hierro
          </button>
        </div>
      )}
      <div className="mt-4 space-y-3">
        {meds.map((m) => (
          <button key={m.id} className={`card w-full p-4 text-left ${m.active ? '' : 'opacity-60'}`} onClick={() => setEdit(m)}>
            <div className="flex items-start justify-between gap-3">
              <span>
                <span className="block font-semibold">{m.name}</span>
                <span className="block text-sm">
                  {m.dose} · {m.times.join(', ')} {m.active ? '' : '· pausado'}
                </span>
                {m.notes && <span className="block text-xs text-muted">{m.notes}</span>}
              </span>
              <Icon name="edit" size={18} className="text-muted" />
            </div>
            <div className="mt-3 flex gap-1.5" aria-label="Últimos 7 días">
              {last7.map((d) => {
                const need = medOn(m, d) ? m.times.length : 0;
                const got = m.times.filter((t) => given.has(doseKey(d, m.id, t))).length;
                return (
                  <span key={d} className="flex flex-1 flex-col items-center gap-1">
                    <span className={`h-2.5 w-full rounded-full ${!need ? 'bg-line/40' : got >= need ? 'bg-forest' : got ? 'bg-sage' : d === today ? 'bg-sand' : 'bg-terra-soft'}`} />
                    <span className="text-[10px] text-muted">{shortDate(dayStart(d) + 12 * 3600_000).slice(0, 2)}</span>
                  </span>
                );
              })}
            </div>
          </button>
        ))}
      </div>
      {meds.length > 0 && <p className="mt-2 text-xs text-muted">Verde: se dio. Rosado: quedó sin marcar.</p>}
      {meds.some((m) => m.active) && (
        <div className="card mt-5 p-4">
          <p className="font-semibold">⏰ Alarmas que suenan</p>
          <p className="mt-1 text-sm">Agregá los horarios al calendario del celular: suena a la hora aunque la app esté cerrada.</p>
          <button className="btn btn-soft mt-3 w-full" onClick={() => addMedAlarms(meds, today)}>
            Agregar alarmas al calendario
          </button>
          <p className="mt-2 text-xs text-muted">Si cambian el horario, borrá el evento viejo del calendario y volvé a agregarlo.</p>
        </div>
      )}
      <MedEditor open={!!edit} med={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />
    </>
  );
}

async function addMedAlarms(meds: Med[], today: string) {
  const ics = medsIcs(meds, today);
  const file = new File([ics], 'alarmas-remedios.ics', { type: 'text/calendar' });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file] });
      return;
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function MedEditor({ open, med, onClose }: { open: boolean; med: Med | null; onClose: () => void }) {
  const s = useStore();
  const [f, setF] = useState<Med | null>(null);
  const [del, setDel] = useState(false);
  useEffect(() => {
    if (!open) return;
    setF(med || { id: newId(), name: '', dose: '', times: ['10:00'], active: true, startDate: todayKey(), createdAt: Date.now() });
  }, [open, med]);
  if (!f) return null;
  const set = <K extends keyof Med>(k: K, v: Med[K]) => setF({ ...f, [k]: v });
  const save = async () => {
    if (!f.name.trim() || !f.dose.trim()) return toast('Completá el nombre y la dosis indicada');
    const times = [...new Set(f.times.filter((t) => /^\d{2}:\d{2}$/.test(t)))].sort();
    if (!times.length) return toast('Agregá al menos un horario');
    await s.put(`meds/${f.id}`, { ...f, name: f.name.trim(), dose: f.dose.trim(), times });
    toast('Guardado');
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title={med ? 'Editar' : 'Nuevo remedio'}>
      <label className="block">
        <span className="eyebrow">Nombre</span>
        <input className="field mt-1" value={f.name} placeholder="Vitamina D" onChange={(e) => set('name', e.target.value)} />
      </label>
      <label className="mt-3 block">
        <span className="eyebrow">Dosis indicada por el pediatra</span>
        <input className="field mt-1" value={f.dose} placeholder="8 gotas" onChange={(e) => set('dose', e.target.value)} />
      </label>
      <p className="eyebrow mb-1 mt-4">Horarios</p>
      <div className="space-y-2">
        {f.times.map((t, i) => (
          <div key={i} className="flex gap-2">
            <input type="time" className="field flex-1" value={t} onChange={(e) => set('times', f.times.map((x, j) => (j === i ? e.target.value : x)))} />
            {f.times.length > 1 && (
              <button className="btn btn-ghost" aria-label="Quitar horario" onClick={() => set('times', f.times.filter((_, j) => j !== i))}>
                <Icon name="x" size={18} />
              </button>
            )}
          </div>
        ))}
      </div>
      <button className="btn btn-ghost mt-2" onClick={() => set('times', [...f.times, '20:00'])}>
        <Icon name="plus" size={18} /> Otro horario
      </button>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <label>
          <span className="eyebrow">Desde</span>
          <input type="date" className="field mt-1" value={f.startDate} onChange={(e) => set('startDate', e.target.value)} />
        </label>
        <label>
          <span className="eyebrow">Hasta (opcional)</span>
          <input type="date" className="field mt-1" value={f.endDate || ''} onChange={(e) => set('endDate', e.target.value || undefined)} />
        </label>
      </div>
      <label className="mt-3 block">
        <span className="eyebrow">Notas</span>
        <input className="field mt-1" value={f.notes || ''} placeholder="Ej.: con la comida, separado de la leche…" onChange={(e) => set('notes', e.target.value)} />
      </label>
      <label className="mt-3 flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" className="h-5 w-5 accent-[var(--forest)]" checked={f.active} onChange={(e) => set('active', e.target.checked)} />
        Activo (si lo desmarcás, se pausa y no avisa)
      </label>
      <p className="mt-2 text-xs text-muted">La app solo te recuerda lo que indicó el pediatra; no sugiere dosis.</p>
      <div className="mt-5 flex gap-3">
        {med && (
          <button className="btn btn-ghost" aria-label="Eliminar" onClick={() => setDel(true)}>
            <Icon name="trash" size={18} />
          </button>
        )}
        <button className="btn btn-primary flex-1" onClick={save}>
          Guardar
        </button>
      </div>
      <Confirm
        open={del}
        onClose={() => setDel(false)}
        title={`¿Eliminar ${f.name || 'este remedio'}?`}
        text="Si solo lo suspendieron por un tiempo, mejor pausalo. Eliminarlo no borra el registro de las dosis ya dadas."
        ok="Eliminar"
        danger
        onOk={async () => {
          await s.remove(`meds/${f.id}`);
          onClose();
        }}
      />
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
function GrowthTab() {
  const s = useStore();
  const rows = useCol<Growth>('growth', (a, b) => b.date.localeCompare(a.date));
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ date: todayKey(), weight: '', length: '', head: '', notes: '' });
  const num = (v: string) => (v.trim() ? Number(v.replace(',', '.')) : undefined);
  const save = async () => {
    const g: Growth = { id: newId(), date: f.date, weightKg: num(f.weight), lengthCm: num(f.length), headCm: num(f.head), notes: f.notes.trim() || undefined, by: s.me || '' };
    if ([g.weightKg, g.lengthCm, g.headCm].some((x) => x !== undefined && !Number.isFinite(x))) return toast('Revisá los números');
    if (g.weightKg === undefined && g.lengthCm === undefined && g.headCm === undefined) return toast('Cargá al menos un dato');
    await s.put(`growth/${g.id}`, g);
    setOpen(false);
    setF({ date: todayKey(), weight: '', length: '', head: '', notes: '' });
    toast('Medición guardada');
  };
  return (
    <>
      <button className="btn btn-primary mt-5 w-full" onClick={() => setOpen(true)}>
        <Icon name="plus" size={18} /> Agregar medición
      </button>
      {s.family?.birth && <p className="mt-3 text-sm text-muted">Edad hoy: {ageOf(s.family.birth).text}</p>}
      <div className="mt-4">
        {rows.length ? (
          <div className="card px-4">
            {rows.map((g) => (
              <div key={g.id} className="flex items-center justify-between gap-3 border-b border-line py-3 last:border-0">
                <span>
                  <span className="block font-medium">{shortDate(dayStart(g.date) + 12 * 3600_000)}</span>
                  <span className="block text-sm">{[g.weightKg && `${String(g.weightKg).replace('.', ',')} kg`, g.lengthCm && `${g.lengthCm} cm`, g.headCm && `PC ${g.headCm} cm`].filter(Boolean).join(' · ')}</span>
                  {g.notes && <span className="block text-xs text-muted">{g.notes}</span>}
                </span>
                <button className="grid h-11 w-11 place-items-center text-muted" aria-label="Eliminar medición" onClick={() => s.remove(`growth/${g.id}`)}>
                  <Icon name="trash" size={18} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <Empty icon="chart" title="Sin mediciones" text="Anotá el peso y la talla de cada control para tenerlos a mano." />
        )}
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title="Nueva medición">
        <label className="block">
          <span className="eyebrow">Fecha</span>
          <input type="date" className="field mt-1" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        </label>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <label>
            <span className="eyebrow">Peso (kg)</span>
            <input inputMode="decimal" className="field mt-1" value={f.weight} onChange={(e) => setF({ ...f, weight: e.target.value })} />
          </label>
          <label>
            <span className="eyebrow">Talla (cm)</span>
            <input inputMode="decimal" className="field mt-1" value={f.length} onChange={(e) => setF({ ...f, length: e.target.value })} />
          </label>
          <label>
            <span className="eyebrow">Cabeza (cm)</span>
            <input inputMode="decimal" className="field mt-1" value={f.head} onChange={(e) => setF({ ...f, head: e.target.value })} />
          </label>
        </div>
        <label className="mt-3 block">
          <span className="eyebrow">Notas</span>
          <input className="field mt-1" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
        </label>
        <button className="btn btn-primary mt-5 w-full" onClick={save}>
          Guardar
        </button>
      </Sheet>
    </>
  );
}
