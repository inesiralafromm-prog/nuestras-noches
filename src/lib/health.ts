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
