// Acciones rápidas: pensadas para un toque, a cualquier hora.
import { useStore } from './store';
import { openSleep, openWaking, validateEvent, live } from './sleep';
import type { Kind, SleepEvent } from './model';
import { toast } from '../components/ui';
import { hhmm } from './time';

export type AskKind = 'nap' | 'night' | 'back';
/** Pide a la hoja de preguntas que se abra para este registro */
export const askSleep = (id: string, kind: AskKind) => window.dispatchEvent(new CustomEvent('nn-ask-sleep', { detail: { id, kind } }));

export function useActions() {
  const s = useStore();
  const evs = s.events;
  const openOf = (k: Kind) => live(evs).filter((e) => e.kind === k && e.end === null).sort((a, b) => b.start - a.start)[0];

  const guard = () => {
    if (s.readOnly) {
      toast('Tu usuario puede ver pero no registrar. Pedí acceso como Editor.');
      return false;
    }
    return true;
  };

  const run = async <T,>(p: Promise<T>, ok: string): Promise<T | undefined> => {
    try {
      const r = await p;
      toast(ok);
      return r;
    } catch (e: any) {
      toast(e?.message || 'No se pudo guardar.');
      return undefined;
    }
  };

  return {
    openSleep: openSleep(evs),
    openWaking: openWaking(evs),
    openFeed: openOf('feed'),
    async startSleep(kind: 'nap' | 'night', at = Date.now()) {
      if (!guard()) return;
      const o = openSleep(evs);
      if (o) {
        toast(`Ya hay ${o.kind === 'nap' ? 'una siesta' : 'un sueño nocturno'} en curso desde las ${hhmm(o.start)}.`);
        return;
      }
      const err = validateEvent({ kind, start: at, end: null }, evs);
      if (err) return toast(err);
      const ev = await run(s.saveEvent({ kind, start: at, end: null }), kind === 'nap' ? 'Siesta iniciada' : 'Buenas noches. Sueño nocturno iniciado');
      if (ev) askSleep(ev.id, kind);
    },
    async finishSleep(extra: Partial<SleepEvent> = {}, at = Date.now()) {
      if (!guard()) return;
      const o = openSleep(evs);
      if (!o) return toast('No hay ningún sueño en curso.');
      const w = openWaking(evs);
      if (w) await s.saveEvent({ ...w, end: at }, 'cerró al terminar la noche');
      await run(s.saveEvent({ ...o, ...extra, end: Math.max(at, o.start + 60_000) }, 'finalizó'), o.kind === 'nap' ? 'Siesta finalizada' : 'Buen día. Noche finalizada');
    },
    /** Despertar: dentro de la noche queda abierto hasta "volvió a dormirse" */
    async waking(extra: Partial<SleepEvent> = {}, at = Date.now()) {
      if (!guard()) return;
      const o = openSleep(evs);
      if (o?.kind === 'night') {
        if (openWaking(evs)) return toast('Ya hay un despertar abierto.');
        await run(s.saveEvent({ kind: 'waking', start: at, end: null, ...extra }), `Despertar registrado a las ${hhmm(at)}`);
      } else if (o?.kind === 'nap') {
        await run(s.saveEvent({ ...o, ...extra, end: at }, 'finalizó'), 'Siesta finalizada');
      } else {
        await run(s.saveEvent({ kind: 'waking', start: at, end: at, ...extra }), `Despertar registrado a las ${hhmm(at)}`);
      }
    },
    async backToSleep(extra: Partial<SleepEvent> = {}, at = Date.now()) {
      if (!guard()) return;
      const w = openWaking(evs);
      if (!w) return;
      const ev = await run(s.saveEvent({ ...w, ...extra, end: Math.max(at, w.start + 60_000) }, 'volvió a dormirse'), 'Volvió a dormirse');
      if (ev && !extra.settle) askSleep(ev.id, 'back');
    },
    async startFeed(extra: Partial<SleepEvent> = {}, at = Date.now()) {
      if (!guard()) return;
      if (openOf('feed')) return toast('Ya hay una toma en curso.');
      await run(s.saveEvent({ kind: 'feed', start: at, end: null, ...extra }), 'Toma iniciada');
    },
    async finishFeed(extra: Partial<SleepEvent> = {}, at = Date.now()) {
      if (!guard()) return;
      const f = openOf('feed');
      if (!f) return;
      await run(s.saveEvent({ ...f, ...extra, end: Math.max(at, f.start + 60_000) }, 'finalizó'), 'Toma finalizada');
    },
    async quick(kind: Kind, extra: Partial<SleepEvent> = {}, msg = 'Registrado') {
      if (!guard()) return;
      const at = Date.now();
      await run(s.saveEvent({ kind, start: at, end: at, ...extra }), msg);
    },
  };
}
