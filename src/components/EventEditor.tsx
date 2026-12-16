import { useEffect, useState } from 'react';
import { useStore } from '../lib/store';
import { ASLEEP_MOOD_OPTIONS, DURATION_KINDS, KIND_LABEL, LATENCY_OPTIONS, MOOD_OPTIONS, SETTLE_OPTIONS, SIDE_OPTIONS, type Kind, type SleepEvent } from '../lib/model';
import { validateEvent } from '../lib/sleep';
import { dur, fromLocalInput, hhmm, shortDate, toLocalInput } from '../lib/time';
import { Chips, Confirm, Icon, Sheet, toast } from './ui';

const KINDS: Kind[] = ['nap', 'night', 'waking', 'feed', 'solids', 'settle', 'cry', 'note', 'change', 'handoff'];

const START_LABEL: Partial<Record<Kind, string>> = { nap: 'Se durmió', night: 'Se durmió', waking: 'Se despertó', feed: 'Empezó la toma', settle: 'Empezó el intento', cry: 'Empezó' };
const END_LABEL: Partial<Record<Kind, string>> = { nap: 'Se despertó', night: 'Se despertó del todo', waking: 'Volvió a dormirse', feed: 'Terminó la toma', settle: 'Terminó', cry: 'Terminó' };
const ONGOING_LABEL: Partial<Record<Kind, string>> = { nap: 'Sigue dormido', night: 'Sigue dormido', waking: 'Sigue despierto' };

/** Fecha y hora por separado: en el celular abre la ruedita de hora directamente */
function When({ label, value, onChange, disabled }: { label: string; value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const [d, t] = value ? value.split('T') : ['', ''];
  return (
    <div className={disabled ? 'opacity-45' : ''}>
      <span className="eyebrow">{label}</span>
      <div className="mt-1 grid grid-cols-[1.25fr_1fr] gap-2">
        <input type="date" aria-label={`${label}: fecha`} className="field" value={d} disabled={disabled} onChange={(e) => e.target.value && onChange(`${e.target.value}T${t || '00:00'}`)} />
        <input type="time" aria-label={`${label}: hora`} className="field text-lg font-semibold tabular-nums" value={t} disabled={disabled} onChange={(e) => e.target.value && onChange(`${d}T${e.target.value}`)} />
      </div>
    </div>
  );
}

export function EventEditor({ open, onClose, event, kind: initialKind, start: initialStart, ongoing: initialOngoing }: { open: boolean; onClose: () => void; event?: SleepEvent | null; kind?: Kind; start?: number; ongoing?: boolean }) {
  const s = useStore();
  const [kind, setKind] = useState<Kind>(event?.kind || initialKind || 'nap');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [ongoing, setOngoing] = useState(false);
  const [f, setF] = useState<Partial<SleepEvent>>({});
  const [err, setErr] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const now = Date.now();
    const k = event?.kind || initialKind || 'nap';
    setKind(k);
    const st = event?.start ?? initialStart ?? now;
    setStart(toLocalInput(st));
    setOngoing(event ? event.end === null : !!initialOngoing);
    setEnd(toLocalInput(event?.end ?? (event ? now : Math.min(now, st + (k === 'nap' ? 40 : k === 'feed' ? 15 : 10) * 60_000))));
    setF({ caregiver: event?.caregiver || s.me || undefined, settle: event?.settle, mood: event?.mood, latency: event?.latency, asleepMood: event?.asleepMood, side: event?.side, outcome: event?.outcome, to: event?.to, notes: event?.notes });
    setErr(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, event?.id]);

  const hasDuration = DURATION_KINDS.includes(kind);
  const members = Object.entries(s.family?.members || {});
  const set = (k: keyof SleepEvent, v: any) => setF((p) => ({ ...p, [k]: v }));

  const save = async () => {
    const st = fromLocalInput(start);
    const en = !hasDuration ? st : ongoing ? null : fromLocalInput(end);
    const e = validateEvent({ kind, start: st, end: en }, s.events, event?.id);
    if (e) return setErr(e);
    setBusy(true);
    try {
      const clean = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, Array.isArray(v) && v.length === 0 ? undefined : v]).filter(([, v]) => v !== undefined && v !== ''));
      if (Array.isArray(f.settle) && !f.settle.length && event?.settle) clean.settle = null;
      if (Array.isArray(f.mood) && !f.mood.length && event?.mood) clean.mood = null;
      if (!f.latency && event?.latency) clean.latency = null;
      if (!f.asleepMood && event?.asleepMood) clean.asleepMood = null;
      await s.saveEvent({ ...(event || {}), ...clean, kind, start: st, end: en }, event ? 'editó' : 'registró');
      toast(event ? 'Cambios guardados' : 'Registro guardado');
      onClose();
    } catch (x: any) {
      setErr(x?.message || 'No se pudo guardar.');
    } finally {
      setBusy(false);
    }
  };

  const showSettle = ['nap', 'night', 'waking', 'settle'].includes(kind);
  const showMood = ['nap', 'night', 'waking', 'cry', 'settle'].includes(kind);

  return (
    <Sheet open={open} onClose={onClose} title={event ? `Editar ${KIND_LABEL[kind].toLowerCase()}` : 'Nuevo registro'}>
      {!event && (
        <div className="mb-5">
          <p className="eyebrow mb-2">Tipo</p>
          <div className="flex flex-wrap gap-2">
            {KINDS.map((k) => (
              <button key={k} className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>
                {KIND_LABEL[k]}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-4">
        <When label={hasDuration ? START_LABEL[kind] || 'Inicio' : 'Hora'} value={start} onChange={setStart} />
        {hasDuration && (
          <>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" className="h-5 w-5 accent-[var(--forest)]" checked={ongoing} onChange={(e) => setOngoing(e.target.checked)} />
              {ONGOING_LABEL[kind] || 'Todavía en curso'}
            </label>
            {!ongoing && <When label={END_LABEL[kind] || 'Fin'} value={end} onChange={setEnd} />}
            {!ongoing && start && end && fromLocalInput(end) > fromLocalInput(start) && <p className="text-sm text-muted">Duración: {dur(fromLocalInput(end) - fromLocalInput(start))}</p>}
          </>
        )}
      </div>

      {members.length > 0 && (
        <div className="mt-5">
          <p className="eyebrow mb-2">{kind === 'handoff' ? 'Quién deja el turno' : 'Quién acompañó'}</p>
          <div className="flex flex-wrap gap-2">
            {members.map(([id, m]) => (
              <button key={id} className="chip" aria-pressed={f.caregiver === id} onClick={() => set('caregiver', id)}>
                {m.nickname}
              </button>
            ))}
          </div>
        </div>
      )}
      {kind === 'handoff' && members.length > 0 && (
        <div className="mt-5">
          <p className="eyebrow mb-2">Quién toma el turno</p>
          <div className="flex flex-wrap gap-2">
            {members.map(([id, m]) => (
              <button key={id} className="chip" aria-pressed={f.to === id} onClick={() => set('to', id)}>
                {m.nickname}
              </button>
            ))}
          </div>
        </div>
      )}

      {showSettle && (
        <div className="mt-5">
          <p className="eyebrow mb-2">{kind === 'waking' ? 'Cómo volvió a dormirse' : 'Forma de conciliación'}</p>
          <p className="-mt-1 mb-2 text-xs text-muted">Podés marcar varias.</p>
          <Chips multi options={SETTLE_OPTIONS} value={f.settle} onChange={(v) => set('settle', v)} />
        </div>
      )}
      {showSettle && kind !== 'settle' && (
        <div className="mt-5">
          <p className="eyebrow mb-2">Cuánto tardó en dormirse</p>
          <Chips options={LATENCY_OPTIONS} value={f.latency} onChange={(v) => set('latency', v)} />
        </div>
      )}
      {(kind === 'night' || kind === 'nap') && (
        <div className="mt-5">
          <p className="eyebrow mb-2">Cómo estaba al dormirse</p>
          <Chips options={ASLEEP_MOOD_OPTIONS} value={f.asleepMood} onChange={(v) => set('asleepMood', v)} />
        </div>
      )}
      {kind === 'settle' && (
        <div className="mt-5">
          <p className="eyebrow mb-2">Resultado</p>
          <Chips options={['Se durmió', 'No se durmió', 'Se durmió y se despertó enseguida']} value={f.outcome} onChange={(v) => set('outcome', v)} />
        </div>
      )}
      {showMood && (
        <div className="mt-5">
          <p className="eyebrow mb-2">{kind === 'nap' || kind === 'night' ? 'Estado al despertar' : 'Estado del bebé'}</p>
          <p className="-mt-1 mb-2 text-xs text-muted">Podés marcar varias.</p>
          <Chips multi options={MOOD_OPTIONS} value={f.mood} onChange={(v) => set('mood', v)} />
        </div>
      )}
      {kind === 'feed' && (
        <div className="mt-5">
          <p className="eyebrow mb-2">Lado</p>
          <Chips options={SIDE_OPTIONS} value={f.side} onChange={(v) => set('side', v)} />
        </div>
      )}

      <label className="mt-5 block">
        <span className="eyebrow">Observaciones (opcional)</span>
        <textarea className="field mt-1 min-h-[88px]" maxLength={1000} value={f.notes || ''} onChange={(e) => set('notes', e.target.value)} placeholder={kind === 'solids' ? 'Qué comió, cómo lo tomó…' : 'Algo que quieran recordar'} />
      </label>

      {err && (
        <p className="mt-4 flex gap-2 rounded-2xl bg-terra-soft p-3 text-sm text-terra-ink" role="alert">
          <Icon name="alert" size={18} /> {err}
        </p>
      )}

      <div className="mt-6 flex gap-3">
        {event && (
          <button className="btn btn-ghost" onClick={() => setConfirmDel(true)} aria-label="Eliminar registro">
            <Icon name="trash" size={18} />
          </button>
        )}
        <button className="btn btn-primary flex-1" disabled={busy} onClick={save}>
          {busy ? 'Guardando…' : 'Guardar'}
        </button>
      </div>

      {event && event.history?.length > 0 && (
        <details className="mt-6 text-sm text-muted">
          <summary className="min-h-11 cursor-pointer py-2">Historial de cambios</summary>
          <ul className="mt-1 space-y-1">
            {[...event.history].reverse().map((h, i) => (
              <li key={i}>
                {shortDate(h.at)} {hhmm(h.at)} · {s.name(h.by)} {h.what}
              </li>
            ))}
          </ul>
        </details>
      )}

      <Confirm
        open={confirmDel}
        onClose={() => setConfirmDel(false)}
        title="¿Eliminar este registro?"
        text="Se quita de la línea de tiempo y de las estadísticas. Queda en el historial y se puede restaurar desde Registro → Eliminados."
        ok="Eliminar"
        danger
        onOk={async () => {
          if (event) {
            await s.deleteEvent(event);
            toast('Registro eliminado');
            onClose();
          }
        }}
      />
    </Sheet>
  );
}
