import { useState } from 'react';
import { ASSISTANT, RED_FLAGS } from '../content/assistant';
import type { AssistantNode } from '../content/types';
import { useActions } from '../lib/actions';
import { useStore } from '../lib/store';
import { Icon } from '../components/ui';
import { go } from '../App';
import { dur, hhmm } from '../lib/time';
import { useNow } from '../components/ui';

/** Asistente nocturno: botones grandes, sin animaciones ni sonidos */
export function NightAssistant() {
  const s = useStore();
  const a = useActions();
  const now = useNow(30_000);
  const [node, setNode] = useState<AssistantNode | null>(null);
  const o = a.openSleep;
  const w = a.openWaking;

  return (
    <div className="pb-4">
      <div className="flex items-center justify-between pt-3">
        <button className="-ml-2 flex min-h-11 items-center gap-1 pr-3 text-forest" onClick={() => (node ? setNode(null) : go('hoy'))}>
          <Icon name="left" size={20} /> {node ? 'Volver' : 'Hoy'}
        </button>
        {!document.documentElement.classList.contains('night') && (
          <button className="btn btn-ghost min-h-10 px-3 text-sm" onClick={() => s.setPrefs({ nightMode: 'on' })}>
            <Icon name="moon" size={16} /> Modo nocturno
          </button>
        )}
      </div>

      {/* registro en un toque */}
      <div className="mt-3 grid grid-cols-2 gap-3">
        {o?.kind === 'night' && !w && (
          <BigBtn onClick={() => a.waking()} label="Se despertó" sub="registrar ahora" />
        )}
        {w && <BigBtn onClick={() => a.backToSleep()} label="Volvió a dormirse" sub={`despierto ${dur(now - w.start)}`} primary />}
        {!o && <BigBtn onClick={() => a.startSleep('night')} label="Empezó la noche" sub="iniciar sueño nocturno" />}
        {!a.openFeed ? <BigBtn onClick={() => a.startFeed()} label="Toma" sub="iniciar ahora" /> : <BigBtn onClick={() => a.finishFeed()} label="Terminó la toma" sub={`desde ${hhmm(a.openFeed.start)}`} primary />}
      </div>

      {!node ? (
        <>
          <h1 className="mt-7 font-serif text-[34px] leading-tight text-forest">¿Qué está pasando ahora?</h1>
          <div className="mt-4 space-y-2.5">
            {ASSISTANT.map((n) => (
              <button key={n.id} onClick={() => setNode(n)} className={`flex min-h-[60px] w-full items-center justify-between rounded-[20px] px-5 text-left text-[17px] font-medium ${n.urgent ? 'bg-terra-soft text-terra-ink' : 'card'}`}>
                {n.label}
                <Icon name="right" size={20} />
              </button>
            ))}
          </div>
          <p className="mt-6 text-sm text-muted">Esto orienta, no diagnostica. Si algo no te cierra o te preocupa, confiá en tu intuición y consultá.</p>
        </>
      ) : (
        <div className="mt-6">
          <p className="text-sm text-muted">{node.label}</p>
          <h1 className={`mt-1 font-serif text-[32px] leading-tight ${node.urgent ? 'text-danger' : 'text-forest'}`}>{node.title}</h1>
          <ol className="mt-5 space-y-3">
            {node.steps.map((st, i) => (
              <li key={i} className="card flex gap-3 p-4 text-[17px]">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-sage-soft text-sm font-semibold text-forest">{i + 1}</span>
                <span>{st}</span>
              </li>
            ))}
          </ol>
          {node.note && <p className="mt-4 rounded-2xl bg-sand p-4 text-sm">{node.note}</p>}
          {node.urgent && (
            <div className="mt-5 rounded-[22px] border border-danger/40 p-5">
              <p className="font-semibold text-danger">Buscá atención médica urgente si:</p>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm">
                {RED_FLAGS.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
              <p className="mt-3 text-sm">
                Emergencias: <strong>911</strong>. También tu emergencia móvil o la línea de tu mutualista.
              </p>
            </div>
          )}
          {node.log && (
            <button
              className="btn btn-soft mt-5 w-full"
              onClick={() => {
                if (node.log === 'waking') a.waking();
                else if (node.log === 'feed') a.startFeed();
                else if (node.log === 'cry') a.quick('cry', { mood: 'Llorando' }, 'Llanto registrado');
                else if (node.log === 'settle') a.quick('settle', {}, 'Intento de conciliación registrado');
                else a.quick('note', { notes: node.label }, 'Observación registrada');
              }}
            >
              <Icon name="plus" size={18} /> Registrar esto
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function BigBtn({ label, sub, onClick, primary }: { label: string; sub?: string; onClick: () => void; primary?: boolean }) {
  return (
    <button onClick={onClick} className={`flex min-h-[76px] flex-col justify-center rounded-[22px] px-4 text-left ${primary ? 'bg-forest text-on-forest' : 'card'}`}>
      <span className="text-[17px] font-semibold">{label}</span>
      {sub && <span className="text-xs opacity-75">{sub}</span>}
    </button>
  );
}
