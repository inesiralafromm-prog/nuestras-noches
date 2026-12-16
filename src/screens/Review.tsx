import { useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import { useCol } from '../lib/useCol';
import { FAMILY_OPTS, HEALTH_OPTS, TOLERANCE_OPTS, compare, options, reviewKey, suggest, weeks, type Option, type Answers, type Decision, type Review as ReviewT, type Trend } from '../lib/review';
import { PROGRAM } from '../content/program';
import { dayStart, shortDate, todayKey } from '../lib/time';
import { Icon, toast } from '../components/ui';
import { go } from '../App';

const TREND: Record<Trend, { icon: string; cls: string; text: string }> = {
  mejor: { icon: '↗', cls: 'text-forest', text: 'mejor' },
  igual: { icon: '→', cls: 'text-muted', text: 'parecido' },
  peor: { icon: '↘', cls: 'text-terra-ink', text: 'más difícil' },
  'sin datos': { icon: '·', cls: 'text-muted', text: 'sin datos' },
};
const DECISION: Record<Decision, { label: string; face: string }> = {
  avanzar: { label: 'Avanzar', face: '👣' },
  repetir: { label: 'Repetir / mantener', face: '🔁' },
  pausar: { label: 'Pausar', face: '⏸️' },
};
const fmt = (k: string) => shortDate(dayStart(k) + 12 * 3600_000);

export function useReviews() {
  return useCol<ReviewT>('reviews', (a, b) => b.to.localeCompare(a.to));
}
/** ¿Toca hacer el repaso? (hay datos y no se hizo en los últimos 6 días) */
export function reviewDue(reviews: ReviewT[], startDate: string | null | undefined, now = Date.now()) {
  const last = reviews[0];
  if (last && dayStart(reviewKey(now)) - dayStart(last.to) < 6 * 86_400_000) return false;
  if (!startDate) return false;
  return dayStart(todayKey(now)) - dayStart(startDate) >= 6 * 86_400_000;
}

export function Review() {
  const s = useStore();
  const reviews = useReviews();
  const now = Date.now();
  const { cur, prev } = useMemo(() => weeks(s.events, now), [s.events]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = compare(cur, prev);
  const [a, setA] = useState<Answers>({});
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const prog = s.program;
  const pday = prog?.status === 'activo' || prog?.status === 'pausado' ? PROGRAM.find((d) => d.day === prog.currentDay) : undefined;
  const sug = suggest(cur, prev, a, pday?.stage ?? null, pday?.day);
  const opts = options(sug, a, cur, prev, pday?.stage ?? null, pday?.day);
  const [pick, setPick] = useState<Option['key'] | 'pausar' | null>(null);
  const chosenKey = pick ?? opts.recommended;
  const chosen: Option =
    chosenKey === 'pausar'
      ? { key: 'suave', decision: 'pausar', title: 'Pausar esta semana', steps: ['Esta semana no suman cambios. Sigan registrando si pueden, sin presión.'] }
      : opts.list.find((o) => o.key === chosenKey) || opts.list[0];
  const done = reviews.find((r) => r.to === cur.to);
  const ready = a.health && a.tolerance && a.family;

  const save = async () => {
    const decision = chosen.decision;
    const r: ReviewT = {
      id: cur.to,
      from: cur.from,
      to: cur.to,
      answers: a,
      suggestion: sug.decision,
      decision,
      at: Date.now(),
      by: s.me || '',
      summary: rows.map((x) => `${x.label}: ${x.prev} → ${x.cur}`),
      chosen: chosenKey === 'pausar' ? 'suave' : chosen.key,
      plan: { title: chosen.title, steps: chosen.steps },
      nextWeek: opts.nextWeek,
    };
    await s.put(`reviews/${cur.to}`, r);
    if (decision === 'pausar' && prog && prog.status === 'activo') await s.setProgram({ ...prog, status: 'pausado', pauseReason: sug.reasons[0], log: [...(prog.log || []), { at: Date.now(), by: s.me || '', what: 'pausó en el repaso semanal' }].slice(-60) });
    if (decision !== 'pausar' && prog?.status === 'pausado') await s.setProgram({ ...prog, status: 'activo', log: [...(prog.log || []), { at: Date.now(), by: s.me || '', what: 'retomó en el repaso semanal' }].slice(-60) });
    toast(chosen.key === 'desafio' ? '¡Desafío aceptado! Va a aparecer en Hoy.' : 'Listo. Va a aparecer en Hoy.');
    setStep(1);
    setA({});
    setPick(null);
  };

  return (
    <div>
      <header className="pt-4">
        <h1 className="font-serif text-[38px] leading-none text-forest">Repaso semanal</h1>
        <p className="mt-2 text-sm text-muted">
          Del {fmt(cur.from)} al {fmt(cur.to)}, comparado con la semana anterior. Son 3 pasos cortos.
        </p>
      </header>

      {done && step === 1 && (
        <div className="mt-4 rounded-2xl bg-sage-soft p-4 text-sm">
          ✓ Ya hicieron el repaso de esta semana. {done.plan ? <>Eligieron: <strong>{done.plan.title}</strong>.</> : <>Decidieron <strong>{DECISION[done.decision].label.toLowerCase()}</strong>.</>} Pueden hacerlo de nuevo si cambió algo.
          {done.plan && (
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {done.plan.steps.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {step === 1 && (
        <>
          <p className="mt-6 font-semibold">1. Qué muestran los registros</p>
          {cur.daysWithData < 4 && <p className="mt-2 rounded-2xl bg-sand p-3 text-sm">Esta semana hay {cur.daysWithData} días con registros. Con menos de 4 los números todavía no dicen mucho.</p>}
          <div className="card mt-3 px-4">
            {rows.map((r) => (
              <div key={r.id} className="flex items-center gap-3 border-b border-line py-3 last:border-0">
                <span className="min-w-0 flex-1 text-sm">{r.label}</span>
                <span className="text-right text-sm tabular-nums">
                  <span className="text-muted">{r.prev}</span> → <strong>{r.cur}</strong>
                </span>
                <span className={`w-6 text-center text-lg ${TREND[r.trend].cls}`} aria-label={TREND[r.trend].text}>
                  {TREND[r.trend].icon}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">↗ mejor · → parecido · ↘ más difícil. Es una tendencia, no una nota.</p>
          <button className="btn btn-primary mt-5 w-full" onClick={() => setStep(2)}>
            Seguir
          </button>
        </>
      )}

      {step === 2 && (
        <>
          <p className="mt-6 font-semibold">2. Cómo fue la semana</p>
          <Q title={`¿Cómo estuvo ${s.family?.babyName || 'el bebé'} de salud?`} opts={HEALTH_OPTS} value={a.health} onPick={(v) => setA({ ...a, health: v })} />
          <Q title="¿Cómo tomó los cambios?" opts={TOLERANCE_OPTS} value={a.tolerance} onPick={(v) => setA({ ...a, tolerance: v })} />
          <Q title="¿Cómo están ustedes?" opts={FAMILY_OPTS} value={a.family} onPick={(v) => setA({ ...a, family: v })} />
          <label className="mt-5 block">
            <span className="text-sm font-medium">¿Qué les funcionó? (opcional)</span>
            <input className="field mt-1" value={a.worked || ''} onChange={(e) => setA({ ...a, worked: e.target.value })} />
          </label>
          <div className="mt-5 flex gap-2">
            <button className="btn btn-ghost" onClick={() => setStep(1)}>
              Atrás
            </button>
            <button className="btn btn-primary flex-1" disabled={!ready} onClick={() => setStep(3)}>
              Ver la sugerencia
            </button>
          </div>
        </>
      )}

      {step === 3 && (
        <>
          <p className="mt-6 font-semibold">3. ¿Qué intentan esta semana?</p>
          <ul className="mt-2 space-y-1 text-sm text-muted">
            {sug.reasons.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
          <div className="mt-4 space-y-3">
            {opts.list.map((o) => {
              const on = chosenKey === o.key;
              return (
                <button key={o.key} className={`w-full rounded-[22px] border-2 p-4 text-left ${on ? 'border-forest bg-sage-soft' : 'border-line bg-card'}`} onClick={() => setPick(o.key)}>
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-muted">{o.key === 'desafio' ? '🌱 Un desafío' : opts.list.length > 1 ? '🌿 A su ritmo' : '🌿 Para esta semana'}</span>
                    {opts.recommended === o.key && opts.list.length > 1 && <span className="rounded-full bg-forest px-2 py-0.5 text-xs font-semibold text-on-forest">Sugerida</span>}
                  </span>
                  <span className="mt-1 block text-lg font-semibold leading-snug">{o.title}</span>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                    {o.steps.map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ul>
                </button>
              );
            })}
          </div>
          {pday && <p className="mt-3 rounded-2xl bg-sand p-3 text-sm">Del curso, día {pday.day}: {pday.advance}</p>}

          <div className="card mt-4 p-4">
            <p className="text-sm font-medium text-muted">Para la semana que viene te propongo</p>
            <p className="mt-1 font-semibold">{opts.nextWeek.title}</p>
            <p className="mt-1 text-sm">{opts.nextWeek.steps[0]}</p>
            <p className="mt-2 text-xs text-muted">Es una idea: en el próximo repaso eligen de nuevo.</p>
          </div>

          <div className="mt-5 flex gap-2">
            <button className="btn btn-ghost" onClick={() => setStep(2)}>
              Atrás
            </button>
            <button className="btn btn-primary flex-1" onClick={save}>
              {chosenKey === 'desafio' ? 'Acepto el desafío' : 'Voy a intentar esto'}
            </button>
          </div>
          {sug.decision !== 'pausar' && (
            <button className="mt-4 w-full text-center text-sm text-muted underline" aria-pressed={chosenKey === 'pausar'} onClick={() => setPick(chosenKey === 'pausar' ? null : 'pausar')}>
              {chosenKey === 'pausar' ? '✓ Esta semana pausamos (tocá para deshacer)' : 'Esta semana no podemos: pausar'}
            </button>
          )}
        </>
      )}

      {reviews.length > 0 && step === 1 && (
        <section className="mt-8">
          <p className="mb-2 font-semibold">Repasos anteriores</p>
          <div className="card px-4">
            {reviews.map((r) => (
              <div key={r.id} className="flex items-center gap-3 border-b border-line py-3 text-sm last:border-0">
                <span className="text-xl">{DECISION[r.decision].face}</span>
                <span className="flex-1">
                  {fmt(r.from)} – {fmt(r.to)}
                  {r.plan ? <span className="block text-xs text-muted">{r.chosen === 'desafio' ? '🌱 ' : ''}{r.plan.title}</span> : null}
                  {r.answers.worked ? <span className="block text-xs text-muted">Funcionó: {r.answers.worked}</span> : null}
                </span>
                <span>{DECISION[r.decision].label}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <button className="btn btn-ghost mt-6 w-full" onClick={() => go('plan')}>
        <Icon name="plan" size={18} /> Ir a Mi plan
      </button>
    </div>
  );
}

function Q<T extends string>({ title, opts, value, onPick }: { title: string; opts: { v: T; label: string }[]; value?: T; onPick: (v: T) => void }) {
  return (
    <div className="mt-4">
      <p className="mb-2 text-sm font-medium">{title}</p>
      <div className="flex flex-wrap gap-2">
        {opts.map((o) => (
          <button key={o.v} className="chip" aria-pressed={value === o.v} onClick={() => onPick(o.v)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
