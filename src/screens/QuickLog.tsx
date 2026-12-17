import { openMeal } from './Food';
import { useState } from 'react';
import { useActions } from '../lib/actions';
import type { Kind } from '../lib/model';
import { dur, hhmm } from '../lib/time';
import { EventEditor } from '../components/EventEditor';
import { Icon, Sheet, useNow } from '../components/ui';
import { go } from '../App';

/** Registro rápido: un toque para lo más común, el detalle es opcional */
export function QuickLog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const a = useActions();
  const now = useNow(15_000);
  const [editor, setEditor] = useState<{ kind?: Kind; ongoing?: boolean } | null>(null);
  const done = (p: Promise<unknown> | void) => {
    Promise.resolve(p).then(onClose);
  };
  const o = a.openSleep;
  const w = a.openWaking;
  const f = a.openFeed;

  const Big = ({ icon, label, sub, onClick, tone = 'card' }: { icon: string; label: string; sub?: string; onClick: () => void; tone?: 'card' | 'forest' | 'lav' | 'terra' }) => (
    <button
      onClick={onClick}
      className={`flex min-h-[84px] flex-col items-start justify-between rounded-[22px] p-4 text-left ${
        tone === 'forest' ? 'bg-forest text-on-forest' : tone === 'lav' ? 'bg-lav text-lav-ink' : tone === 'terra' ? 'bg-terra-soft text-terra-ink' : 'card'
      }`}
    >
      <Icon name={icon} />
      <span>
        <span className="block font-semibold leading-tight">{label}</span>
        {sub && <span className="block text-xs opacity-90">{sub}</span>}
      </span>
    </button>
  );

  return (
    <>
      <Sheet open={open && !editor} onClose={onClose} title="Registrar">
        {(o || w || f) && (
          <div className="mb-4 space-y-2">
            {o && (
              <div className="flex items-center justify-between rounded-[22px] bg-lav px-4 py-3 text-lav-ink">
                <span>
                  <span className="block text-sm">{o.kind === 'nap' ? 'Siesta' : 'Noche'} en curso desde {hhmm(o.start)}</span>
                  <span className="text-lg font-semibold tabular-nums">{dur(now - o.start)}</span>
                </span>
                <button className="btn bg-forest text-on-forest" onClick={() => done(a.finishSleep())}>
                  <Icon name="stop" size={18} /> {o.kind === 'nap' ? 'Finalizar' : 'Despertó del todo'}
                </button>
              </div>
            )}
            {w && (
              <div className="flex items-center justify-between rounded-[22px] bg-sand px-4 py-3">
                <span>
                  <span className="block text-sm">Despierto desde {hhmm(w.start)}</span>
                  <span className="text-lg font-semibold tabular-nums">{dur(now - w.start)}</span>
                </span>
                <button className="btn btn-primary" onClick={() => done(a.backToSleep())}>
                  Volvió a dormirse
                </button>
              </div>
            )}
            {f && (
              <div className="flex items-center justify-between rounded-[22px] bg-terra-soft px-4 py-3 text-terra-ink">
                <span>
                  <span className="block text-sm">Toma desde {hhmm(f.start)}</span>
                  <span className="text-lg font-semibold tabular-nums">{dur(now - f.start)}</span>
                </span>
                <button className="btn bg-terra text-white" onClick={() => done(a.finishFeed())}>
                  Terminar toma
                </button>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          {!o && <Big icon="moon" label="Iniciar siesta" tone="forest" onClick={() => done(a.startSleep('nap'))} />}
          {!o && <Big icon="moon" label="Sueño nocturno" sub="Empieza la noche" tone="lav" onClick={() => done(a.startSleep('night'))} />}
          {o?.kind === 'night' && !w && <Big icon="eye" label="Se despertó" sub="Queda abierto hasta que vuelva a dormirse" tone="forest" onClick={() => done(a.waking())} />}
          {!f && <Big icon="drop" label="Iniciar toma" sub="Pecho" tone="terra" onClick={() => done(a.startFeed())} />}
          <Big icon="note" label="Observación" onClick={() => setEditor({ kind: 'note' })} />
          <Big icon="wave" label="Llanto o inquietud" onClick={() => setEditor({ kind: 'cry' })} />
          <Big icon="hand" label="Intento de conciliación" onClick={() => setEditor({ kind: 'settle' })} />
          <Big icon="spoon" label="Comida" sub="Alimentación complementaria" onClick={() => {
              onClose();
              openMeal();
            }} />
          <Big icon="swap" label="Relevo" sub="Cambio de cuidador" onClick={() => setEditor({ kind: 'handoff' })} />
          <Big icon="clock" label="Registro anterior" sub="Cargar o corregir horas" onClick={() => setEditor({})} />
        </div>
        {!o && (
          <div className="mt-3 grid grid-cols-2 gap-3">
            <button className="btn btn-soft" onClick={() => setEditor({ kind: 'nap', ongoing: true })}>
              <Icon name="clock" size={18} /> Siesta: elegir hora
            </button>
            <button className="btn btn-soft" onClick={() => setEditor({ kind: 'night', ongoing: true })}>
              <Icon name="clock" size={18} /> Noche: elegir hora
            </button>
          </div>
        )}
        <button
          className="btn btn-ghost mt-4 w-full"
          onClick={() => {
            onClose();
            go('noche');
          }}
        >
          <Icon name="moon" size={18} /> Asistente nocturno: ¿qué está pasando?
        </button>
      </Sheet>
      <EventEditor
        open={!!editor}
        kind={editor?.kind}
        ongoing={editor?.ongoing}
        onClose={() => {
          setEditor(null);
          onClose();
        }}
      />
    </>
  );
}
