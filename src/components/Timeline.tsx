import type { SleepEvent } from '../lib/model';
import { KIND_LABEL, asText } from '../lib/model';
import { endOf, live, overlap } from '../lib/sleep';
import { dayStart, DAY, dur, hhmm } from '../lib/time';

const COLOR: Record<string, string> = {
  nap: 'var(--nap)',
  night: 'var(--night)',
  waking: 'var(--wake)',
  feed: 'var(--feed)',
  settle: 'var(--lav-ink)',
  cry: 'var(--danger)',
};

/** Barra de 24 h (00:00 → 24:00, hora de Montevideo) con bloques proporcionales */
export function DayBar({ events, dayKey, now, onSelect, tall = false, from = 0 }: { events: SleepEvent[]; dayKey: string; now: number; onSelect?: (e: SleepEvent) => void; tall?: boolean; from?: number }) {
  const lo = dayStart(dayKey) + from * 3600_000;
  const hi = lo + DAY;
  const pct = (t: number) => ((Math.min(Math.max(t, lo), hi) - lo) / DAY) * 100;
  const L = live(events).filter((e) => overlap(e.start, Math.max(endOf(e, now), e.start + 60_000), lo, hi) > 0 || (e.start >= lo && e.start < hi));
  const blocks = L.filter((e) => e.kind === 'nap' || e.kind === 'night');
  const marks = L.filter((e) => e.kind !== 'nap' && e.kind !== 'night');
  const h = tall ? 'h-14' : 'h-6';
  const nowPct = now >= lo && now < hi ? pct(now) : null;
  return (
    <div className={`relative ${h} w-full overflow-hidden rounded-xl bg-sand/70`}>
      {/* períodos despierto = fondo arena; sueño = bloques */}
      {blocks.map((e) => (
        <button
          key={e.id}
          type="button"
          onClick={() => onSelect?.(e)}
          className="absolute inset-y-0 rounded-[6px]"
          style={{ left: `${pct(e.start)}%`, width: `${Math.max(0.6, pct(endOf(e, now)) - pct(e.start))}%`, background: COLOR[e.kind], opacity: e.end === null ? 0.75 : 1 }}
          aria-label={`${KIND_LABEL[e.kind]} ${hhmm(e.start)}–${e.end ? hhmm(e.end) : 'en curso'}`}
          title={`${KIND_LABEL[e.kind]} ${hhmm(e.start)}–${e.end ? hhmm(e.end) : 'en curso'}`}
        />
      ))}
      {marks.map((e) => {
        const isRange = e.end !== null && e.end - e.start > 60_000 && (e.kind === 'waking' || e.kind === 'feed' || e.kind === 'settle' || e.kind === 'cry');
        const top = e.kind === 'feed' ? 'bottom-0 h-1/3' : e.kind === 'waking' ? 'top-0 h-1/3' : 'top-1/3 h-1/3';
        return (
          <button
            key={e.id}
            type="button"
            onClick={() => onSelect?.(e)}
            className={`absolute ${top} rounded-full`}
            style={{
              left: `${pct(e.start)}%`,
              width: isRange ? `${Math.max(0.8, pct(endOf(e, now)) - pct(e.start))}%` : tall ? '6px' : '4px',
              background: COLOR[e.kind] || 'var(--muted)',
            }}
            aria-label={`${KIND_LABEL[e.kind]} ${hhmm(e.start)}`}
            title={`${KIND_LABEL[e.kind]} ${hhmm(e.start)}`}
          />
        );
      })}
      {nowPct !== null && <span className="absolute inset-y-0 w-[2px] bg-ink/60" style={{ left: `${nowPct}%` }} aria-hidden="true" />}
    </div>
  );
}

export function HourScale({ from = 0 }: { from?: number }) {
  const ticks = [0, 6, 12, 18, 24];
  return (
    <div className="relative mt-1 h-4 text-[11px] text-muted">
      {ticks.map((t) => (
        <span key={t} className="absolute -translate-x-1/2" style={{ left: `${(t / 24) * 100}%`, transform: t === 0 ? 'none' : t === 24 ? 'translateX(-100%)' : undefined }}>
          {String((t + from) % 24).padStart(2, '0')}
        </span>
      ))}
    </div>
  );
}

export function Legend() {
  const items = [
    ['Sueño nocturno', 'var(--night)'],
    ['Siesta', 'var(--nap)'],
    ['Despertar', 'var(--wake)'],
    ['Toma', 'var(--feed)'],
    ['Conciliación', 'var(--lav-ink)'],
    ['Despierto', 'var(--sand)'],
  ];
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {items.map(([l, c]) => (
        <span key={l} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />
          {l}
        </span>
      ))}
    </div>
  );
}

export function EventRow({ e, now, name, onClick }: { e: SleepEvent; now: number; name: (id?: string) => string; onClick: () => void }) {
  const hasRange = e.end !== e.start;
  const detail = [asText(e.settle), asText(e.mood, ', '), e.side, e.outcome].filter(Boolean).join(' · ');
  return (
    <button type="button" onClick={onClick} className="flex w-full items-start gap-3 border-b border-line py-3 text-left last:border-0">
      <span className="mt-1.5 h-3 w-3 shrink-0 rounded-full" style={{ background: COLOR[e.kind] || 'var(--muted)' }} />
      <span className="flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="font-medium">{KIND_LABEL[e.kind]}</span>
          <span className="text-sm tabular-nums text-muted">
            {hhmm(e.start)}
            {hasRange ? `–${e.end ? hhmm(e.end) : 'ahora'}` : ''}
          </span>
        </span>
        <span className="block text-sm text-muted">
          {hasRange && (e.end ? dur(e.end - e.start) : `en curso · ${dur(now - e.start)}`)}
          {hasRange && detail ? ' · ' : ''}
          {detail}
          {e.kind === 'handoff' && e.to ? `${name(e.caregiver)} → ${name(e.to)}` : ''}
        </span>
        {e.notes && <span className="mt-0.5 block text-sm">{e.notes}</span>}
        <span className="block text-xs text-muted">Acompañó: {name(e.caregiver || e.by)}</span>
      </span>
    </button>
  );
}
