// Salud: medicamentos y vitaminas (lo que indicó el pediatra), dosis dadas,
// consultas médicas y controles de crecimiento. La app no sugiere dosis.

export type Med = {
  id: string;
  name: string;
  dose: string; // tal como lo indicó el pediatra: "8 gotas", "1 ml"
  times: string[]; // "HH:MM"
  active: boolean;
  notes?: string;
  startDate: string; // YYYY-MM-DD
  endDate?: string;
  createdAt: number;
};

export type MedDose = { given: boolean; at: number; by: string };

export type Appointment = {
  id: string;
  at: number; // epoch ms
  kind: 'control' | 'consulta' | 'vacunas' | 'estudio' | 'urgencia' | 'otra';
  title: string;
  professional?: string;
  place?: string;
  questions?: string; // preguntas para llevar
  summary?: string; // qué dijeron / indicaciones
  done?: boolean;
  remind: number[]; // minutos antes
  createdAt: number;
  createdBy: string;
};

export type Growth = { id: string; date: string; weightKg?: number; lengthCm?: number; headCm?: number; notes?: string; by: string };

export const APPT_KIND: Record<Appointment['kind'], string> = {
  control: 'Control pediátrico',
  consulta: 'Consulta',
  vacunas: 'Vacunas',
  estudio: 'Estudio o análisis',
  urgencia: 'Urgencia',
  otra: 'Otra',
};

export const REMIND_OPTIONS: { min: number; label: string }[] = [
  { min: 24 * 60, label: 'El día anterior (24 h antes)' },
  { min: 120, label: '2 horas antes' },
  { min: 30, label: '30 minutos antes' },
];

export const doseKey = (date: string, medId: string, time: string) => `${date}__${medId}__${time.replace(':', '')}`;

/** ¿El medicamento corresponde a esa fecha? */
export const medOn = (m: Med, date: string) => m.active && m.startDate <= date && (!m.endDate || date <= m.endDate);

export const DEFAULT_MEDS = (today: string): Omit<Med, 'id'>[] => [
  { name: 'Vitamina D', dose: '8 gotas', times: ['10:00'], active: true, startDate: today, notes: 'Indicada por el pediatra.', createdAt: Date.now() },
  { name: 'Hierro', dose: '1 ml', times: ['10:00'], active: true, startDate: today, notes: 'Indicado por el pediatra.', createdAt: Date.now() },
];

/** Archivo de calendario (.ics) con una alarma diaria por cada horario de los
 *  remedios activos. El calendario del celular sí suena, aunque la app esté cerrada. */
export function medsIcs(meds: Med[], fromDate: string, stamp = Date.now()): string {
  const active = meds.filter((m) => m.active && (!m.endDate || m.endDate >= fromDate));
  const byTime = new Map<string, Med[]>();
  for (const m of active) for (const t of m.times) if (/^\d{1,2}:\d{2}$/.test(t)) byTime.set(t.padStart(5, '0'), [...(byTime.get(t.padStart(5, '0')) || []), m]);
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  const d = (s: string) => s.replace(/-/g, '');
  const utc = new Date(stamp).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nuestras noches//Remedios//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const [t, ms] of [...byTime].sort()) {
    const start = ms.map((m) => (m.startDate > fromDate ? m.startDate : fromDate)).sort()[0];
    const ends = ms.map((m) => m.endDate);
    const until = ends.every(Boolean) ? (ends as string[]).sort().at(-1)! : '';
    const what = ms.map((m) => `${m.name} (${m.dose})`).join(' y ');
    const title = `💊 ${what}`;
    lines.push(
      'BEGIN:VEVENT',
      `UID:nn-med-${t.replace(':', '')}-${ms.map((m) => m.id).join('-')}@nuestras-noches`,
      `DTSTAMP:${utc}`,
      `DTSTART:${d(start)}T${t.replace(':', '')}00`,
      'DURATION:PT5M',
      `RRULE:FREQ=DAILY${until ? `;UNTIL=${d(until)}T235959` : ''}`,
      `SUMMARY:${esc(title)}`,
      `DESCRIPTION:${esc(`Hora de ${what}. Después marcalo en Nuestras noches → Salud.`)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${esc(title)}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
