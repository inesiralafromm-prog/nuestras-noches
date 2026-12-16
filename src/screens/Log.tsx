import { useEffect, useState } from 'react';
import { useStore } from '../lib/store';
import type { SleepEvent } from '../lib/model';
import { KIND_LABEL } from '../lib/model';
import { dayStats, endOf, overlap, nightStats } from '../lib/sleep';
import { addDays, dayStart, DAY, dur, hhmm, longDate, monthKey, todayKey, shortDate } from '../lib/time';
import { DayBar, EventRow, HourScale, Legend } from '../components/Timeline';
import { EventEditor } from '../components/EventEditor';
import { Empty, Icon, toast, useNow } from '../components/ui';

export function Log() {
  const s = useStore();
  const now = useNow(30_000);
  const [day, setDay] = useState(todayKey());
  const [sel, setSel] = useState<SleepEvent | null>(null);
  const [adding, setAdding] = useState(false);
  const [view, setView] = useState<'dia' | 'eliminados'>('dia');

  useEffect(() => {
    // registros que atraviesan la medianoche: cargar también el mes anterior
    s.loadMonth(monthKey(dayStart(day)));
    s.loadMonth(monthKey(dayStart(day) - DAY));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day]);

  const lo = dayStart(day);
  const evs = s.events
    .filter((e) => !e.deleted && (overlap(e.start, Math.max(endOf(e, now), e.start + 1), lo, lo + DAY) > 0 || (e.start >= lo && e.start < lo + DAY)))
    .sort((a, b) => a.start - b.start);
  const st = dayStats(s.events, day, now);
  const ns = nightStats(s.events, day, now);
  const isToday = day === todayKey(now);
  const deleted = s.events.filter((e) => e.deleted).sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <div>
      <header className="flex items-end justify-between pt-4">
        <h1 className="font-serif text-[38px] leading-none text-forest">Registro</h1>
        <div className="flex gap-1 rounded-full bg-sand p-1 text-sm">
          <button className={`min-h-9 rounded-full px-3 ${view === 'dia' ? 'bg-card font-semibold' : ''}`} onClick={() => setView('dia')}>
            Día
          </button>
          <button className={`min-h-9 rounded-full px-3 ${view === 'eliminados' ? 'bg-card font-semibold' : ''}`} onClick={() => setView('eliminados')}>
            Eliminados
          </button>
        </div>
      </header>

      {view === 'eliminados' ? (
        <div className="mt-5">
          {deleted.length === 0 ? (
            <Empty icon="trash" title="No hay registros eliminados" text="Lo que eliminen en los últimos dos meses aparece acá y se puede restaurar." />
          ) : (
            <div className="card px-4">
              {deleted.map((e) => (
                <div key={e.id} className="flex items-center justify-between gap-3 border-b border-line py-3 last:border-0">
                  <span>
                    <span className="block font-medium">{KIND_LABEL[e.kind]}</span>
                    <span className="text-sm text-muted">
                      {shortDate(e.start)} · {hhmm(e.start)}
                      {e.end && e.end !== e.start ? `–${hhmm(e.end)}` : ''}
                    </span>
                  </span>
                  <button
                    className="btn btn-soft"
                    onClick={async () => {
                      await s.restoreEvent(e);
                      toast('Registro restaurado');
                    }}
                  >
                    Restaurar
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="mt-5 flex items-center justify-between">
            <button className="grid h-11 w-11 place-items-center rounded-full bg-card" onClick={() => setDay(addDays(day, -1))} aria-label="Día anterior">
              <Icon name="left" />
            </button>
            <label className="relative text-center">
              <span className="font-semibold">{isToday ? 'Hoy' : longDate(lo + 12 * 3600_000)}</span>
              <input type="date" className="absolute inset-0 opacity-0" value={day} max={todayKey(now)} onChange={(e) => e.target.value && setDay(e.target.value)} aria-label="Elegir fecha" />
            </label>
            <button className="grid h-11 w-11 place-items-center rounded-full bg-card disabled:opacity-30" disabled={isToday} onClick={() => setDay(addDays(day, 1))} aria-label="Día siguiente">
              <Icon name="right" />
            </button>
          </div>

          <div className="card mt-4 p-4">
            <DayBar events={s.events} dayKey={day} now={now} onSelect={setSel} tall />
            <HourScale />
            <div className="mt-3">
              <Legend />
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center text-sm">
              <div>
                <p className="font-semibold">{st.logged ? dur(st.total) : '—'}</p>
                <p className="text-xs text-muted">Total 24 h</p>
              </div>
              <div>
                <p className="font-semibold">{st.logged ? `${st.naps} · ${dur(st.day)}` : '—'}</p>
                <p className="text-xs text-muted">Siestas</p>
              </div>
              <div>
                <p className="font-semibold">{ns ? `${hhmm(ns.bedtime)}` : '—'}</p>
                <p className="text-xs text-muted">Se durmió de noche</p>
              </div>
            </div>
            <p className="mt-3 text-xs text-muted">El día va de 00:00 a 24:00 (hora de Uruguay). Una noche que cruza la medianoche se reparte entre los dos días.</p>
          </div>

          <div className="mt-5 flex items-center justify-between">
            <h2 className="text-[19px] font-semibold">Eventos</h2>
            <button className="btn btn-soft" onClick={() => setAdding(true)}>
              <Icon name="plus" size={18} /> Agregar
            </button>
          </div>
          <div className="mt-3">
            {evs.length === 0 ? (
              <Empty icon="list" title="Sin registros este día" text="Que no haya registros no significa que no haya dormido. Podés cargar un registro anterior con las horas aproximadas." />
            ) : (
              <div className="card px-4">
                {evs.map((e) => (
                  <EventRow key={e.id} e={e} now={now} name={s.name} onClick={() => setSel(e)} />
                ))}
              </div>
            )}
          </div>
        </>
      )}

      <EventEditor open={!!sel} event={sel} onClose={() => setSel(null)} />
      <EventEditor open={adding} start={isToday ? undefined : lo + 12 * 3600_000} onClose={() => setAdding(false)} />
    </div>
  );
}
