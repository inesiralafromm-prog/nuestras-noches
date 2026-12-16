import { useEffect, useState } from 'react';
import { useStore } from '../lib/store';
import { mean, rangeStats, type NightStats, type DayStats } from '../lib/sleep';
import { addDays, clock, dayStart, dur, hours, monthKey, prevMonth, todayKey, dm } from '../lib/time';
import { insights } from '../lib/insights';
import { DayBar, HourScale, Legend } from '../components/Timeline';
import { Empty, Icon, Section, useNow } from '../components/ui';
import { go } from '../App';

const RANGES: { n: number | 'todo'; label: string }[] = [
  { n: 7, label: '7 días' },
  { n: 14, label: '14 días' },
  { n: 30, label: '30 días' },
  { n: 90, label: '3 meses' },
  { n: 'todo', label: 'Todo' },
];

export function Evolution() {
  const s = useStore();
  const now = useNow(60_000);
  const [sel, setSel] = useState<number | 'todo'>(7);
  // "Todo": desde el nacimiento (o el primer registro, si es más reciente)
  const first = s.events[0]?.start;
  const fromKey = sel === 'todo' ? (first ? todayKey(first) : todayKey()) : addDays(todayKey(), -sel);
  const n = sel === 'todo' ? Math.max(7, Math.round((dayStart(todayKey()) - dayStart(fromKey)) / 86_400_000) + 1) : sel;
  useEffect(() => {
    // carga todos los meses del período
    const start = sel === 'todo' ? (s.family?.birth?.slice(0, 7) ?? monthKey(Date.now())) : monthKey(dayStart(addDays(todayKey(), -n)));
    let m = monthKey(Date.now());
    for (let i = 0; i < 36 && m >= start; i++) {
      s.loadMonth(m);
      m = prevMonth(m);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel]);
  const r = rangeStats(s.events, n, now);
  const nm = (x: number, f: (v: number) => string) => (Number.isFinite(x) ? f(x) : '—');
  const ins = insights(s.events, now);
  const nights = r.nights;
  const maxTotal = Math.max(16 * 3600_000, ...r.series.map((d) => d.total));
  // Las vistas día por día muestran como máximo los últimos 31 días; los
  // promedios y la comparación por semana usan el período completo.
  const LIM = 31;
  const daily = r.series.slice(-LIM);
  const dailyNights = nights.slice(-LIM);
  const cut = r.series.length > LIM;

  return (
    <div>
      <header className="pt-4">
        <h1 className="font-serif text-[38px] leading-none text-forest">Evolución</h1>
        <p className="mt-2 text-sm text-muted">Promedios de {sel === 'todo' ? `todo lo registrado (${n} días)` : `los últimos ${n} días`}. Solo cuentan los días con registros: un día sin registrar no es un día sin sueño.</p>
      </header>
      <button className="card mt-4 flex w-full items-center gap-3 p-4 text-left" onClick={() => go('repaso')}>
        <span className="text-2xl">🧭</span>
        <span className="flex-1">
          <span className="block font-semibold">Repaso semanal</span>
          <span className="block text-xs text-muted">Qué cambió y qué hacer la semana que viene</span>
        </span>
        <Icon name="right" size={18} className="text-muted" />
      </button>
      <div className="scroll-x -mx-5 mt-4 flex gap-2 px-5">
        {RANGES.map((x) => (
          <button key={x.label} className="chip shrink-0 justify-center whitespace-nowrap" aria-pressed={sel === x.n} onClick={() => setSel(x.n)}>
            {x.label}
          </button>
        ))}
      </div>

      {r.daysWithData < 2 ? (
        <div className="mt-6">
          <Empty icon="chart" title="Todavía hay pocos datos" text={`Hay ${r.daysWithData} ${r.daysWithData === 1 ? 'día registrado' : 'días registrados'} en este período. Con 2 o más días completos aparecen los promedios y gráficos.`} />
        </div>
      ) : (
        <>
          <p className="mt-4 text-xs text-muted">
            Días con registros: {r.daysWithData} de {r.days} ({r.daysComplete} completos, usados para el total diario). Noches completas: {nights.filter((x) => x && x.wake !== null).length}.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Tile label="Sueño total en 24 h" value={nm(r.avgTotal, (v) => hours(v))} />
            <Tile label="Sueño diurno" value={nm(r.avgDay, (v) => hours(v))} />
            <Tile label="Sueño nocturno" value={nm(r.avgNight, (v) => hours(v))} />
            <Tile label="Despertares por noche" value={nm(r.avgWakings, (v) => v.toFixed(1).replace('.', ','))} />
            <Tile label="Tramo nocturno más largo" value={nm(r.avgLongest, (v) => dur(v))} />
            <Tile label="Duración de siestas" value={nm(r.avgNap, (v) => dur(v))} />
            <Tile label="Hora de dormir" value={nm(r.avgBedtime, clock)} />
            <Tile label="Hora de despertar" value={nm(r.avgWake, clock)} />
          </div>

          {cut && <p className="mt-6 rounded-2xl bg-sand px-4 py-3 text-sm">Los gráficos día por día muestran los últimos {LIM} días. Los promedios de arriba y la comparación por semana usan todo el período.</p>}

          <Section title="Sueño de cada día">
            <div className="card p-4">
              <Bars
                items={daily.map((d) => ({ key: d.key, parts: d.logged ? [{ v: d.night, c: 'var(--night)' }, { v: d.day, c: 'var(--nap)' }] : [], label: d.logged ? hours(d.total) : 'sin datos' }))}
                max={maxTotal}
              />
              <div className="mt-3 flex gap-4 text-xs text-muted">
                <Dot c="var(--night)" t="Noche" />
                <Dot c="var(--nap)" t="Siestas" />
              </div>
            </div>
          </Section>

          <Section title="Despertares por noche">
            <NightBars nights={dailyNights} keys={daily.map((d) => d.key)} pick={(x) => x.wakings} fmt={(v) => String(v)} color="var(--wake)" />
          </Section>

          <Section title="Tramo de sueño más largo">
            <NightBars nights={dailyNights} keys={daily.map((d) => d.key)} pick={(x) => x.longest} fmt={(v) => dur(v)} color="var(--night)" />
          </Section>

          <Section title="Duración de las siestas">
            <div className="card p-4">
              <Bars
                items={daily.map((d: DayStats) => ({
                  key: d.key,
                  parts: d.napDurations.length ? [{ v: mean(d.napDurations), c: 'var(--nap)' }] : [],
                  label: d.napDurations.length ? `${d.napDurations.length} · ${dur(mean(d.napDurations))}` : '—',
                }))}
                max={Math.max(90 * 60_000, ...r.series.map((d) => (d.napDurations.length ? mean(d.napDurations) : 0)))}
              />
              <p className="mt-2 text-xs text-muted">Promedio por día y cantidad de siestas.</p>
            </div>
          </Section>

          {n >= 14 && <Weekly series={r.series} nights={nights} />}

          <Section title="Mapa de horarios de sueño">
            <div className="card p-4">
              <div className="space-y-1.5">
                {daily.map((d) => (
                  <div key={d.key} className="flex items-center gap-2">
                    <span className="w-11 shrink-0 text-right text-[11px] tabular-nums text-muted">{dm(dayStart(d.key) + 43_200_000)}</span>
                    <div className="flex-1">
                      <DayBar events={s.events} dayKey={d.key} now={now} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="ml-[52px]">
                <HourScale />
              </div>
              <div className="mt-3">
                <Legend />
              </div>
            </div>
          </Section>

          <Section title="Formas de conciliación">
            <Shares data={r.settle} empty="Todavía no registraron formas de conciliación en este período." />
          </Section>

          <Section title="Quién acompañó">
            <Shares data={Object.fromEntries(Object.entries(r.caregivers).map(([k, v]) => [s.name(k), v]))} empty="Sin datos de acompañamiento." />
            <p className="mt-2 text-xs text-muted">Cantidad de registros por persona. Sirve para repartir el descanso, no para comparar.</p>
          </Section>
        </>
      )}

      {ins.length > 0 && (
        <Section title="Patrones">
          <div className="space-y-3">
            {ins.map((i) => (
              <div key={i.id} className="card p-4">
                <p className="font-semibold">{i.title}</p>
                <p className="mt-1 text-sm">{i.text}</p>
                <p className="mt-2 text-xs text-muted">Basado en: {i.basis}</p>
              </div>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-4">
      <p className="text-[22px] font-semibold tabular-nums tracking-tight">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}
const Dot = ({ c, t }: { c: string; t: string }) => (
  <span className="inline-flex items-center gap-1.5">
    <span className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />
    {t}
  </span>
);

/** Barras horizontales: una fila por día, legibles en el celular */
function Bars({ items, max }: { items: { key: string; parts: { v: number; c: string }[]; label: string }[]; max: number }) {
  return (
    <div className="space-y-1.5">
      {items.map((it) => (
        <div key={it.key} className="flex items-center gap-2 text-[12px]">
          <span className="w-11 shrink-0 text-right tabular-nums text-muted">{dm(dayStart(it.key) + 43_200_000)}</span>
          <div className="flex h-4 flex-1 overflow-hidden rounded-md bg-sand/60">
            {it.parts.map((p, i) => (
              <span key={i} style={{ width: `${(p.v / max) * 100}%`, background: p.c }} />
            ))}
          </div>
          <span className={`w-20 shrink-0 tabular-nums ${it.parts.length ? '' : 'text-muted'}`}>{it.label}</span>
        </div>
      ))}
    </div>
  );
}

function NightBars({ nights, keys, pick, fmt, color }: { nights: (NightStats | null)[]; keys: string[]; pick: (n: NightStats) => number; fmt: (v: number) => string; color: string }) {
  const done = nights.map((x) => (x && x.wake !== null ? x : null));
  if (done.filter(Boolean).length === 0) return <Empty title="Sin noches completas" text="Registren el inicio y el final del sueño nocturno para ver esta evolución." />;
  const max = Math.max(1, ...done.map((x) => (x ? pick(x) : 0)));
  return (
    <div className="card p-4">
      <Bars items={keys.map((k, i) => ({ key: k, parts: done[i] ? [{ v: pick(done[i]!), c: color }] : [], label: done[i] ? fmt(pick(done[i]!)) : 'sin datos' }))} max={max * 1.1} />
      <p className="mt-2 text-xs text-muted">Cada fila es la noche que empezó ese día.</p>
    </div>
  );
}

function Shares({ data, empty }: { data: Record<string, number>; empty: string }) {
  const entries = Object.entries(data).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((a, [, v]) => a + v, 0);
  if (!total) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <div className="card space-y-2.5 p-4">
      {entries.map(([k, v]) => (
        <div key={k}>
          <div className="flex justify-between text-sm">
            <span>{k}</span>
            <span className="tabular-nums text-muted">
              {v} · {Math.round((v / total) * 100)}%
            </span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-sand">
            <div className="h-full rounded-full bg-sage" style={{ width: `${(v / total) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function Weekly({ series, nights }: { series: DayStats[]; nights: (NightStats | null)[] }) {
  const weeks: { label: string; total: number; wakings: number; longest: number; days: number }[] = [];
  for (let i = series.length; i > 0; i -= 7) {
    const ss = series.slice(Math.max(0, i - 7), i).filter((d) => d.logged);
    const nn = nights.slice(Math.max(0, i - 7), i).filter((x): x is NightStats => !!x && x.wake !== null);
    const first = series[Math.max(0, i - 7)];
    weeks.unshift({
      label: `Desde ${dm(dayStart(first.key) + 43_200_000)}`,
      total: mean(ss.map((d) => d.total)),
      wakings: mean(nn.map((x) => x.wakings)),
      longest: mean(nn.map((x) => x.longest)),
      days: ss.length,
    });
  }
  const f = weeks[0];
  const l = weeks[weeks.length - 1];
  const cell = (v: number, fm: (x: number) => string) => (Number.isFinite(v) ? fm(v) : '—');
  return (
    <Section title="Comparación semanal">
      <div className="card overflow-x-auto p-4">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="pb-2 font-medium">Semana</th>
              <th className="pb-2 font-medium">Total/día</th>
              <th className="pb-2 font-medium">Despertares</th>
              <th className="pb-2 font-medium">Tramo largo</th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((w) => (
              <tr key={w.label} className="border-t border-line">
                <td className="py-2">
                  {w.label}
                  <span className="block text-xs text-muted">{w.days} días con datos</span>
                </td>
                <td className="tabular-nums">{cell(w.total, (x) => hours(x))}</td>
                <td className="tabular-nums">{cell(w.wakings, (x) => x.toFixed(1).replace('.', ','))}</td>
                <td className="tabular-nums">{cell(w.longest, dur)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {weeks.length >= 2 && Number.isFinite(f.longest) && Number.isFinite(l.longest) && (
          <p className="mt-3 text-sm">
            Primera vs. última semana: el tramo más largo pasó de <strong>{dur(f.longest)}</strong> a <strong>{dur(l.longest)}</strong>
            {Number.isFinite(f.wakings) && Number.isFinite(l.wakings) && (
              <>
                {' '}
                y los despertares de <strong>{f.wakings.toFixed(1).replace('.', ',')}</strong> a <strong>{l.wakings.toFixed(1).replace('.', ',')}</strong> por noche
              </>
            )}
            . Las noches difíciles son parte del proceso.
          </p>
        )}
      </div>
    </Section>
  );
}
