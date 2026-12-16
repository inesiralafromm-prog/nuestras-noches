// Repaso semanal: compara los últimos 7 días completos con los 7 anteriores y,
// junto con lo que cuenta la familia, sugiere avanzar, repetir o pausar.
// Siempre es una sugerencia: decide la familia. Las reglas siguen los
// criterios del programa (un cambio a la vez, pausar ante enfermedad o
// desborde, volver un escalón si hay mucha angustia).
import type { SleepEvent } from './model';
import { SETTLE_LEVEL, asList } from './model';
import { live, mean, rangeStats, type RangeStats } from './sleep';
import { DAY, addDays, dayStart, dayKey, dur, hours } from './time';

export type Health = 'bien' | 'enfermo' | 'molestias';
export type Tolerance = 'calma' | 'protesta' | 'angustia' | 'sin-cambios';
export type Family = 'bien' | 'cansados' | 'desbordados';
export type Answers = { health?: Health; tolerance?: Tolerance; family?: Family; worked?: string; change?: string };
export type Decision = 'avanzar' | 'repetir' | 'pausar';

export const HEALTH_OPTS: { v: Health; label: string }[] = [
  { v: 'bien', label: 'Bien' },
  { v: 'molestias', label: 'Dientes, vacunas u otra molestia' },
  { v: 'enfermo', label: 'Enferma, con fiebre o con dolor' },
];
export const TOLERANCE_OPTS: { v: Tolerance; label: string }[] = [
  { v: 'calma', label: 'Con calma' },
  { v: 'protesta', label: 'Protesta, pero se calma con nosotros' },
  { v: 'angustia', label: 'Se angustia mucho' },
  { v: 'sin-cambios', label: 'Todavía no hicimos cambios' },
];
export const FAMILY_OPTS: { v: Family; label: string }[] = [
  { v: 'bien', label: 'Bien' },
  { v: 'cansados', label: 'Cansados, pero podemos' },
  { v: 'desbordados', label: 'Desbordados' },
];

export type Week = RangeStats & {
  from: string;
  to: string;
  onsets: number; // veces que se registró cómo se durmió
  breastShare: number; // proporción de esas veces con pecho (NaN si no hay)
  assistance: number; // nivel medio de ayuda 0..5 (NaN si no hay)
  cries: number; // registros de llanto por día con datos
};

function week(evs: SleepEvent[], now: number): Week {
  const r = rangeStats(evs, 7, now);
  const to = addDays(dayKey(now), -1);
  const from = addDays(to, -6);
  const lo = dayStart(from);
  const hi = dayStart(to) + DAY;
  const inRange = live(evs).filter((e) => e.start >= lo && e.start < hi);
  const onsetEvs = inRange.filter((e) => (e.kind === 'nap' || e.kind === 'night' || e.kind === 'waking' || e.kind === 'settle') && asList(e.settle).length);
  const levels = onsetEvs
    .map((e) => Math.min(...asList(e.settle).map((m) => SETTLE_LEVEL[m] ?? NaN).filter(Number.isFinite)))
    .filter(Number.isFinite);
  const cries = inRange.filter((e) => e.kind === 'cry').length;
  return {
    ...r,
    from,
    to,
    onsets: onsetEvs.length,
    breastShare: onsetEvs.length ? onsetEvs.filter((e) => asList(e.settle).includes('Pecho')).length / onsetEvs.length : NaN,
    assistance: mean(levels),
    cries: r.daysWithData ? cries / r.daysWithData : NaN,
  };
}

export function weeks(evs: SleepEvent[], now = Date.now()) {
  return { cur: week(evs, now), prev: week(evs, now - 7 * DAY) };
}

export type Trend = 'mejor' | 'igual' | 'peor' | 'sin datos';
export type Row = { id: string; label: string; cur: string; prev: string; trend: Trend; note?: string };

const fin = Number.isFinite;
function trend(cur: number, prev: number, minDiff: number, higherIsBetter: boolean): Trend {
  if (!fin(cur) || !fin(prev)) return 'sin datos';
  const d = cur - prev;
  if (Math.abs(d) < minDiff) return 'igual';
  return d > 0 === higherIsBetter ? 'mejor' : 'peor';
}
const show = (v: number, f: (x: number) => string) => (fin(v) ? f(v) : '—');
const pct = (x: number) => `${Math.round(x * 100)} %`;

/** Filas de comparación. "Mejor" describe la dirección, no un puntaje del bebé. */
export function compare(cur: Week, prev: Week): Row[] {
  return [
    { id: 'wakings', label: 'Despertares por noche', cur: show(cur.avgWakings, (v) => v.toFixed(1).replace('.', ',')), prev: show(prev.avgWakings, (v) => v.toFixed(1).replace('.', ',')), trend: trend(cur.avgWakings, prev.avgWakings, 0.5, false) },
    { id: 'longest', label: 'Tramo nocturno más largo', cur: show(cur.avgLongest, dur), prev: show(prev.avgLongest, dur), trend: trend(cur.avgLongest, prev.avgLongest, 30 * 60_000, true) },
    { id: 'total', label: 'Sueño total en 24 h', cur: show(cur.avgTotal, hours), prev: show(prev.avgTotal, hours), trend: trend(cur.avgTotal, prev.avgTotal, 30 * 60_000, true), note: 'Cambia poco de una semana a otra; sirve para ver que no baje mucho.' },
    { id: 'breast', label: 'Veces que se durmió con pecho', cur: show(cur.breastShare, pct), prev: show(prev.breastShare, pct), trend: trend(cur.breastShare, prev.breastShare, 0.1, false), note: 'El pecho sigue siempre disponible: esto solo muestra si otras formas de dormirse van ganando lugar.' },
    { id: 'assist', label: 'Nivel de ayuda para dormirse (0 a 5)', cur: show(cur.assistance, (v) => v.toFixed(1).replace('.', ',')), prev: show(prev.assistance, (v) => v.toFixed(1).replace('.', ',')), trend: trend(cur.assistance, prev.assistance, 0.5, true), note: '0 es pecho, 5 es sin ayuda. No es una nota: muestra hacia dónde se mueve.' },
    { id: 'cries', label: 'Registros de llanto por día', cur: show(cur.cries, (v) => v.toFixed(1).replace('.', ',')), prev: show(prev.cries, (v) => v.toFixed(1).replace('.', ',')), trend: trend(cur.cries, prev.cries, 0.5, false) },
  ];
}

export type Suggestion = { decision: Decision; title: string; reasons: string[]; next: string[] };

/** Sugerencia a partir de los datos y las respuestas. */
export function suggest(cur: Week, prev: Week, a: Answers, stage: 1 | 2 | 3 | null, day?: number): Suggestion {
  const rows = compare(cur, prev);
  const worse = rows.filter((r) => r.trend === 'peor' && (r.id === 'wakings' || r.id === 'longest' || r.id === 'cries'));
  const better = rows.filter((r) => r.trend === 'mejor');

  if (a.health === 'enfermo')
    return {
      decision: 'pausar',
      title: 'Pausar hasta que se recupere',
      reasons: ['Con fiebre, dolor o enfermedad lo primero es el cuidado: más pecho, más brazos y nada nuevo.'],
      next: ['Consultá al pediatra si te preocupa cómo está.', 'Seguí registrando si pueden, sin presión.', 'Cuando esté bien unos días, retomen desde el último paso que toleraba.'],
    };
  if (a.family === 'desbordados')
    return {
      decision: 'pausar',
      title: 'Pausar y cuidar a la familia',
      reasons: ['Si ustedes están desbordados, el programa pasa a segundo plano. Un adulto descansado acompaña mejor.'],
      next: ['Repartan turnos para que cada uno duerma un tramo seguido.', 'Pidan ayuda a alguien de confianza para descansar de día.', 'Si el cansancio o la tristeza no ceden, hablalo con tu médico o el pediatra.'],
    };
  if (cur.daysWithData < 4)
    return {
      decision: 'repetir',
      title: 'Seguir una semana más registrando',
      reasons: [`Hay ${cur.daysWithData} ${cur.daysWithData === 1 ? 'día' : 'días'} con registros esta semana: con menos de 4 no se pueden sacar conclusiones.`],
      next: ['Registren al menos la hora de dormir, los despertares y cómo se durmió.', 'Si se olvidan, se puede cargar después desde Registro.'],
    };
  if (a.tolerance === 'angustia')
    return {
      decision: 'repetir',
      title: 'Volver un paso y bajar el ritmo',
      reasons: ['Cuando el cambio genera mucha angustia, conviene volver al escalón anterior unos días.', 'Responder al llanto y ofrecer el pecho cuando lo necesita no es retroceder.'],
      next: ['Vuelvan a la forma de dormirse que la calmaba la semana pasada.', 'Prueben el cambio de nuevo en unos días, de a una cosa por vez.'],
    };
  if (a.health === 'molestias')
    return {
      decision: 'repetir',
      title: 'Mantener lo que ya hacen, sin sumar cambios',
      reasons: ['Con dientes, vacunas u otras molestias es esperable que duerma peor unos días.'],
      next: ['Sostengan la rutina y den todo el consuelo que necesite.', 'Cuando pase la molestia, sigan con el próximo paso.'],
    };
  if (worse.length >= 2)
    return {
      decision: 'repetir',
      title: 'Repetir esta etapa unos días más',
      reasons: [`Empeoró: ${worse.map((r) => r.label.toLowerCase()).join(' y ')}. Puede ser un cambio del desarrollo, una molestia o que el paso fue rápido.`],
      next: ['Repitan el paso actual hasta que esté más estable.', 'Si empeoró de golpe, piensen en dientes, enfermedad o cambios del desarrollo.'],
    };
  if (a.tolerance === 'sin-cambios' && stage !== 1)
    return {
      decision: 'repetir',
      title: 'Probar el paso de esta etapa',
      reasons: ['Todavía no probaron el cambio de esta etapa, así que no hay nada que evaluar.'],
      next: ['Elijan un momento tranquilo (por ejemplo, la primera siesta) para probarlo.', 'Un solo cambio por vez.'],
    };
  // Todavía en la semana de observación: avanzar es seguir los días del plan
  if (stage === 1 && day && day < 7)
    return {
      decision: 'avanzar',
      title: `Seguir con el plan (día ${day + 1})`,
      reasons: ['Están en la semana de observación: lo importante es registrar y armar la rutina, sin cambiar cómo se duerme.'],
      next: [`Sigan con el día ${day + 1} de Mi plan.`, 'Registren cómo se duerme cada vez: eso es lo que después muestra el avance.'],
    };
  return {
    decision: 'avanzar',
    title: stage === 3 ? 'Consolidar y armar el plan para seguir' : 'Avanzar al próximo paso',
    reasons: [
      a.tolerance === 'calma' ? 'Toleró los cambios con calma.' : a.tolerance === 'protesta' ? 'Protesta un poco, pero se calma con ustedes: es esperable en un cambio.' : 'La semana de observación está completa.',
      better.length ? `Mejoró: ${better.map((r) => r.label.toLowerCase()).join(', ')}.` : 'Los números están estables, sin empeorar.',
    ],
    next:
      stage === 1 || stage === null
        ? ['Sumen otra forma de consuelo (brazos, caricias, voz), con el pecho siempre disponible.', 'Que papá acompañe algunos momentos de dormir.']
        : stage === 2
          ? ['Reduzcan la ayuda de a un escalón (por ejemplo, de brazos a caricias en la cuna).', 'Si un escalón cuesta, vuelvan al anterior sin culpa.']
          : ['Sostengan lo que funcionó y anoten qué les sirvió.', 'Repasen de nuevo en una semana.'],
  };
}

/** Clave del repaso: el último día incluido (ayer). */
export const reviewKey = (now = Date.now()) => addDays(dayKey(now), -1);

export type Review = {
  id: string;
  from: string;
  to: string;
  answers: Answers;
  suggestion: Decision;
  decision: Decision;
  at: number;
  by: string;
  summary: string[];
  chosen?: 'suave' | 'desafio';
  plan?: { title: string; steps: string[] };
  nextWeek?: { title: string; steps: string[] };
};

export type Option = { key: 'suave' | 'desafio'; decision: Decision; title: string; steps: string[] };
type Step = { title: string; steps: string[] };

/** Próximo paso de cada etapa del programa (orientativo). */
const STAGE_STEP: Record<1 | 2 | 3, Step> = {
  1: { title: 'Sumar otra forma de consuelo', steps: ['Sumen otra forma de consuelo (brazos, caricias, voz), con el pecho siempre disponible.', 'Que el otro adulto acompañe algunos momentos de dormir.'] },
  2: { title: 'Bajar un escalón de ayuda', steps: ['Reduzcan la ayuda de a un escalón (por ejemplo, de brazos a caricias en la cuna).', 'Si un escalón cuesta, vuelvan al anterior sin culpa.'] },
  3: { title: 'Consolidar lo que funcionó', steps: ['Sostengan lo que funcionó y anoten qué les sirvió.', 'Repasen de nuevo en una semana.'] },
};
const KEEP: Step = { title: 'Sostener lo que ya hacen', steps: ['Seguir igual una semana más, sin sumar cambios.', 'Registrar cómo se duerme para ver si se afianza.'] };

/**
 * Convierte la sugerencia en opciones para elegir: una a su ritmo y, cuando es
 * seguro, otra como desafío. Con enfermedad, angustia, molestias o familia
 * desbordada no se propone desafío. También sugiere qué viene la semana próxima.
 */
export function options(sug: Suggestion, a: Answers, cur: Week, prev: Week, stage: 1 | 2 | 3 | null, day?: number): { list: Option[]; recommended: 'suave' | 'desafio'; nextWeek: Step } {
  const st = (stage ?? 1) as 1 | 2 | 3;
  const after = STAGE_STEP[Math.min(3, st + 1) as 1 | 2 | 3];
  const worse = compare(cur, prev).filter((r) => r.trend === 'peor' && (r.id === 'wakings' || r.id === 'longest' || r.id === 'cries')).length >= 2;
  const unsafe = sug.decision === 'pausar' || a.tolerance === 'angustia' || a.health === 'molestias' || worse;
  const own: Option = { key: 'suave', decision: sug.decision, title: sug.title, steps: sug.next };

  if (unsafe) return { list: [own], recommended: 'suave', nextWeek: sug.decision === 'pausar' ? { title: 'Retomar con calma', steps: ['Cuando esté todo más tranquilo, retomen desde el último paso que les funcionaba.'] } : { title: STAGE_STEP[st].title, steps: STAGE_STEP[st].steps } };
  // semana de observación: no hay desafío de sueño todavía
  if (stage === 1 && day && day < 7) return { list: [own], recommended: 'suave', nextWeek: STAGE_STEP[1] };
  if (sug.decision === 'avanzar')
    return {
      list: [
        { key: 'suave', decision: 'repetir', ...KEEP },
        { key: 'desafio', decision: 'avanzar', title: sug.title, steps: sug.next },
      ],
      recommended: 'desafio',
      nextWeek: st >= 3 ? STAGE_STEP[3] : after,
    };
  // repetir por pocos datos o porque no probaron el paso: el desafío es probarlo en un momento tranquilo
  return {
    list: [own, { key: 'desafio', decision: 'repetir', title: `Si se animan: ${STAGE_STEP[st].title.toLowerCase()}`, steps: ['Pruébenlo en un solo momento tranquilo (por ejemplo, la primera siesta).', ...STAGE_STEP[st].steps.slice(0, 1)] }],
    recommended: 'suave',
    nextWeek: STAGE_STEP[st],
  };
}
