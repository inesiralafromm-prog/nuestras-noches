import { useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import { useCol } from '../lib/useCol';
import { FAMILY_OPTS, HEALTH_OPTS, TOLERANCE_OPTS, compare, reviewKey, suggest, weeks, type Answers, type Decision, type Review as ReviewT, type Trend } from '../lib/review';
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
  const [choice, setChoice] = useState<Decision | null>(null);
  const done = reviews.find((r) => r.to === cur.to);
  const ready = a.health && a.tolerance && a.family;

  const save = async () => {
    const decision = choice || sug.decision;
    const r: ReviewT = { id: cur.to, from: cur.from, to: cur.to, answers: a, suggestion: sug.decision, decision, at: Date.now(), by: s.me || '', summary: rows.map((x) => `${x.label}: ${x.prev} → ${x.cur}`) };
    await s.put(`reviews/${cur.to}`, r);
    if (decision === 'pausar' && prog && prog.status === 'activo') await s.setProgram({ ...prog, status: 'pausado', pauseReason: sug.reasons[0], log: [...(prog.log || []), { at: Date.now(), by: s.me || '', what: 'pausó en el repaso semanal' }].slice(-60) });
    if (decision !== 'pausar' && prog?.status === 'pausado') await s.setProgram({ ...prog, status: 'activo', log: [...(prog.log || []), { at: Date.now(), by: s.me || '', what: 'retomó en el repaso semanal' }].slice(-60) });
    toast('Repaso guardado');
    setStep(1);
    setA({});
    setChoice(null);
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
          ✓ Ya hicieron el repaso de esta semana: decidieron <strong>{DECISION[done.decision].label.toLowerCase()}</strong>. Pueden hacerlo de nuevo si cambió algo.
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
          <p className="mt-6 font-semibold">3. Qué hacer la próxima semana</p>
          <div className="card mt-3 p-5">
            <p className="text-3xl">{DECISION[sug.decision].face}</p>
            <p className="mt-2 text-xl font-semibold leading-snug">{sug.title}</p>
            <ul className="mt-3 space-y-1.5 text-sm">
              {sug.reasons.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
            <p className="mt-4 text-sm font-medium">Próximos pasos</p>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
              {sug.next.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
            {pday && <p className="mt-4 rounded-2xl bg-sand p-3 text-xs">Del curso, día {pday.day}: {pday.advance}</p>}
          </div>
          <p className="mb-2 mt-5 text-sm font-medium">¿Qué deciden?</p>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(DECISION) as Decision[]).map((d) => (
              <button key={d} className={`flex min-h-[76px] flex-col items-center justify-center rounded-2xl border text-[13px] font-medium ${(choice || sug.decision) === d ? 'border-forest bg-sage-soft' : 'border-line bg-card'}`} onClick={() => setChoice(d)}>
                <span className="text-xl">{DECISION[d].face}</span>
                {DECISION[d].label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">La sugerencia es una ayuda: deciden ustedes.</p>
          <div className="mt-5 flex gap-2">
            <button className="btn btn-ghost" onClick={() => setStep(2)}>
              Atrás
            </button>
            <button className="btn btn-primary flex-1" onClick={save}>
              Guardar
            </button>
          </div>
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
