// Recomendaciones por reglas transparentes: cada una dice en qué registros se
// basa. No diagnostican ni atribuyen causas médicas.
import type { SleepEvent } from './model';
import { SETTLE_LEVEL, asList } from './model';
import { live, mean, median, nightStats, type NightStats } from './sleep';
import { addDays, clock, dayKey, DAY, dur, minuteOfDay } from './time';

export type Insight = { id: string; title: string; text: string; basis: string; tone: 'neutral' | 'calm' | 'soft' };

const fmtRange = (a: number, b: number) => `${dayKey(a).slice(8)}/${dayKey(a).slice(5, 7)} al ${dayKey(b).slice(8)}/${dayKey(b).slice(5, 7)}`;

export function insights(evs: SleepEvent[], now = Date.now()): Insight[] {
  const out: Insight[] = [];
  const L = live(evs);
  const since7 = now - 7 * DAY;
  const since14 = now - 14 * DAY;
  const naps7 = L.filter((e) => e.kind === 'nap' && e.end !== null && e.start >= since7);
  const naps14 = L.filter((e) => e.kind === 'nap' && e.end !== null && e.start >= since14 && e.start < since7);

  // 1. Horarios en que suelen empezar las siestas
  if (naps7.length >= 4) {
    const buckets: Record<number, number> = {};
    for (const n of naps7) {
      const h = Math.floor(minuteOfDay(n.start) / 60);
      buckets[h] = (buckets[h] || 0) + 1;
    }
    const top = Object.entries(buckets)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([h]) => `${String(h).padStart(2, '0')}:00–${String(+h + 1).padStart(2, '0')}:00`)
      .sort();
    out.push({
      id: 'nap-times',
      title: 'Cuándo suelen empezar las siestas',
      text: `Las siestas se concentran en estas franjas: ${top.join(', ')}. Puede servir para estar atentos a las señales de cansancio un rato antes.`,
      basis: `${naps7.length} siestas registradas en los últimos 7 días.`,
      tone: 'neutral',
    });
  }

  // 2. Tendencia de duración de siestas
  if (naps7.length >= 4 && naps14.length >= 4) {
    const a = median(naps7.map((n) => (n.end as number) - n.start));
    const b = median(naps14.map((n) => (n.end as number) - n.start));
    const diff = a - b;
    if (Math.abs(diff) >= 8 * 60_000)
      out.push({
        id: 'nap-trend',
        title: diff > 0 ? 'Las siestas vienen un poco más largas' : 'Las siestas vienen un poco más cortas',
        text: `Duración típica esta semana: ${dur(a)} (la anterior: ${dur(b)}). Es un cambio respecto a su propio promedio, no una evaluación.`,
        basis: `Mediana de ${naps7.length} siestas (últimos 7 días) contra ${naps14.length} (7 días previos).`,
        tone: 'calm',
      });
  }

  // 3. Despertares nocturnos
  const nights: NightStats[] = [];
  for (let i = 1; i <= 14; i++) {
    const n = nightStats(L, addDays(dayKey(now), -i), now);
    if (n && n.wake !== null) nights.push({ ...n, key: String(i) });
  }
  const recent = nights.filter((n) => +n.key <= 7);
  const prior = nights.filter((n) => +n.key > 7);
  if (recent.length >= 3) {
    const w = mean(recent.map((n) => n.wakings));
    let text = `En promedio, ${w.toFixed(1).replace('.', ',')} despertares registrados por noche.`;
    if (prior.length >= 3) {
      const p = mean(prior.map((n) => n.wakings));
      text += ` La semana anterior: ${p.toFixed(1).replace('.', ',')}.`;
    }
    text += ' A esta edad es frecuente despertarse de noche, y muchos despertares tienen que ver con hambre o necesidad de cercanía.';
    out.push({ id: 'wakings', title: 'Despertares de las últimas noches', text, basis: `${recent.length} noches completas registradas en los últimos 7 días.`, tone: 'soft' });
  }

  // 4. Horario de los despertares
  const wk = L.filter((e) => e.kind === 'waking' && e.start >= since7);
  if (wk.length >= 4) {
    const buckets: Record<number, number> = {};
    for (const e of wk) {
      const h = Math.floor(minuteOfDay(e.start) / 60);
      buckets[h] = (buckets[h] || 0) + 1;
    }
    const [h, c] = Object.entries(buckets).sort((a, b) => b[1] - a[1])[0];
    if (c >= 3)
      out.push({
        id: 'waking-hour',
        title: 'Un horario que se repite',
        text: `${c} de los ${wk.length} despertares registrados fueron entre las ${String(h).padStart(2, '0')}:00 y las ${String(+h + 1).padStart(2, '0')}:00. Saberlo puede ayudar a organizar quién está disponible en esa franja.`,
        basis: `Despertares registrados del ${fmtRange(since7, now)}.`,
        tone: 'neutral',
      });
  }

  // 5. Formas de acompañamiento
  const settled = L.filter((e) => asList(e.settle).length > 0 && e.start >= since7 && (e.kind === 'nap' || e.kind === 'night' || e.kind === 'waking' || e.kind === 'settle'));
  if (settled.length >= 5) {
    const c: Record<string, number> = {};
    for (const e of settled) for (const m of asList(e.settle)) c[m] = (c[m] || 0) + 1;
    const list = Object.entries(c)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => `${k.toLowerCase()} (${v})`);
    const other = settled.filter((e) => asList(e.settle).some((m) => (SETTLE_LEVEL[m] ?? 0) > 0)).length;
    out.push({
      id: 'settle',
      title: 'Cómo se viene acompañando el sueño',
      text: `Formas registradas: ${list.join(', ')}. ${other ? `${other} de ${settled.length} veces se usó una forma distinta al pecho.` : 'Por ahora predomina el pecho, y está bien: los cambios se suman de a poco.'}`,
      basis: `${settled.length} registros con forma de conciliación en los últimos 7 días.`,
      tone: 'calm',
    });
  }

  // 6. Hora de dormir
  if (recent.length >= 3) {
    const mins = recent.map((n) => minuteOfDay(n.bedtime));
    const spread = Math.max(...mins.map((m) => Math.min(Math.abs(m - median(mins)), 1440 - Math.abs(m - median(mins)))));
    out.push({
      id: 'bedtime',
      title: 'Hora de dormir',
      text: `La noche empezó alrededor de las ${clock(median(mins))}${spread > 60 ? `, con diferencias de hasta ${dur(spread * 60_000)} entre noches` : ', con bastante regularidad'}. Una hora de dormir parecida cada día ayuda a que el ritmo se ordene.`,
      basis: `${recent.length} noches registradas en los últimos 7 días.`,
      tone: 'neutral',
    });
  }

  return out;
}
