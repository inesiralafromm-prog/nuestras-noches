// Preguntas cortas justo después de registrar que se durmió (noche, siesta o
// "volvió a dormirse"). Todo con botones; se puede saltar y completar después
// editando el registro.
import { useEffect, useState } from 'react';
import { useStore } from '../lib/store';
import { ASLEEP_MOOD_OPTIONS, LATENCY_OPTIONS, SETTLE_OPTIONS } from '../lib/model';
import type { AskKind } from '../lib/actions';
import { Chips, Sheet, toast } from './ui';

type Ask = { id: string; kind: AskKind };

export function SleepQuestions() {
  const s = useStore();
  const [ask, setAsk] = useState<Ask | null>(null);
  const [settle, setSettle] = useState<string[]>([]);
  const [latency, setLatency] = useState<string | undefined>();
  const [mood, setMood] = useState<string | undefined>();
  const [notes, setNotes] = useState('');
  const [showNote, setShowNote] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const f = (e: Event) => {
      const d = (e as CustomEvent<Ask>).detail;
      if (!d?.id) return;
      setSettle([]);
      setLatency(undefined);
      setMood(undefined);
      setNotes('');
      setShowNote(false);
      setAsk(d);
    };
    window.addEventListener('nn-ask-sleep', f);
    return () => window.removeEventListener('nn-ask-sleep', f);
  }, []);

  if (!ask) return null;
  const full = ask.kind === 'night';
  const title = ask.kind === 'back' ? '¿Cómo se volvió a dormir?' : ask.kind === 'nap' ? '¿Cómo se durmió la siesta?' : '¿Cómo se durmió?';
  const close = () => setAsk(null);
  const any = settle.length || latency || mood || notes.trim();

  const save = async () => {
    const ev = s.events.find((e) => e.id === ask.id);
    if (!ev) return close();
    setBusy(true);
    try {
      const extra: Record<string, unknown> = {};
      if (settle.length) extra.settle = settle;
      if (latency) extra.latency = latency;
      if (mood) extra.asleepMood = mood;
      const n = notes.trim();
      if (n) extra.notes = ev.notes ? `${ev.notes}\n${n}` : n;
      await s.saveEvent({ ...ev, ...extra }, 'anotó cómo se durmió');
      toast('Anotado');
      close();
    } catch (e: any) {
      toast(e?.message || 'No se pudo guardar.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open onClose={close} title={title}>
      <p className="eyebrow mb-2">Cómo se durmió</p>
      <p className="-mt-1 mb-2 text-xs text-muted">Podés marcar varias.</p>
      <Chips multi options={SETTLE_OPTIONS.filter((o) => o !== 'Otra')} value={settle} onChange={setSettle} />

      <p className="eyebrow mt-5 mb-2">Cuánto tardó</p>
      <Chips options={LATENCY_OPTIONS} value={latency} onChange={setLatency} />

      {full && (
        <>
          <p className="eyebrow mt-5 mb-2">Cómo estaba</p>
          <Chips options={ASLEEP_MOOD_OPTIONS} value={mood} onChange={setMood} />

          {showNote ? (
            <textarea
              className="field mt-5 min-h-[80px]"
              maxLength={500}
              autoFocus
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej.: le están saliendo los dientes, durmió poco de día…"
            />
          ) : (
            <button className="btn btn-ghost mt-4 w-full" onClick={() => setShowNote(true)}>
              + Anotar algo más
            </button>
          )}
        </>
      )}

      <div className="mt-5 grid grid-cols-2 gap-3">
        <button className="btn btn-soft" onClick={close}>
          Saltar
        </button>
        <button className="btn btn-primary" disabled={busy || !any} onClick={save}>
          Guardar
        </button>
      </div>
      <p className="mt-3 text-center text-xs text-muted">Si ahora no podés, lo completás después tocando el registro.</p>
    </Sheet>
  );
}
