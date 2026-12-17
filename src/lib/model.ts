// Modelo de datos compartido por la app y las pruebas.

export type Kind =
  | 'nap' // siesta
  | 'night' // sueño nocturno
  | 'waking' // despertar nocturno
  | 'feed' // lactancia
  | 'solids' // alimentación complementaria
  | 'settle' // intento de conciliación
  | 'cry' // llanto o inquietud
  | 'note' // observación
  | 'change' // cambio de rutina
  | 'handoff'; // relevo entre cuidadores

export type HistoryEntry = { at: number; by: string; what: string };

export type SleepEvent = {
  id: string;
  kind: Kind;
  start: number; // epoch ms
  end: number | null; // null = en curso
  by: string; // id de quien lo registró
  caregiver?: string; // id de quien acompañó
  settle?: string | string[]; // formas de conciliación (una o varias)
  mood?: string | string[]; // estado al despertar / del bebé (uno o varios)
  latency?: string; // cuánto tardó en dormirse
  asleepMood?: string; // cómo estaba al dormirse
  side?: string; // lactancia: izquierdo / derecho / ambos
  outcome?: string; // intento de conciliación: se durmió / no
  to?: string; // relevo: quién toma el turno
  notes?: string;
  createdAt: number;
  updatedAt: number;
  updatedBy: string;
  history: HistoryEntry[];
  deleted?: boolean;
};

export const SLEEP_KINDS: Kind[] = ['nap', 'night'];
export const DURATION_KINDS: Kind[] = ['nap', 'night', 'waking', 'feed', 'settle', 'cry'];

export const KIND_LABEL: Record<Kind, string> = {
  nap: 'Siesta',
  night: 'Sueño nocturno',
  waking: 'Despertar',
  feed: 'Lactancia',
  solids: 'Alimentación complementaria',
  settle: 'Intento de conciliación',
  cry: 'Llanto o inquietud',
  note: 'Observación',
  change: 'Cambio de rutina',
  handoff: 'Relevo',
};

export const SETTLE_OPTIONS = [
  'Pecho',
  'Brazos',
  'Movimiento suave',
  'Caricias',
  'Voz',
  'Presencia del adulto',
  'Se durmió con poca ayuda',
  'Se durmió sin ayuda adicional',
  'Otra',
];

export const MOOD_OPTIONS = [
  'Tranquilo',
  'Contento',
  'Inquieto',
  'Llorando',
  'Con señales de hambre',
  'Con señales de cansancio',
];

export const LATENCY_OPTIONS = ['Menos de 10 min', '10 a 20 min', '20 a 40 min', 'Más de 40 min'];
export const ASLEEP_MOOD_OPTIONS = ['Tranquila', 'Inquieta', 'Llorando'];

export const SIDE_OPTIONS = ['Izquierdo', 'Derecho', 'Ambos'];

/** Nivel de ayuda de cada forma de conciliación (0 = más asistencia). Se usa
 *  solo para mostrar tendencias, nunca como puntaje. */
export const SETTLE_LEVEL: Record<string, number> = {
  Pecho: 0,
  Brazos: 1,
  'Movimiento suave': 1,
  Caricias: 2,
  Voz: 3,
  'Presencia del adulto': 3,
  'Se durmió con poca ayuda': 4,
  'Se durmió sin ayuda adicional': 5,
};

export type Member = { nickname: string; role: 'mama' | 'papa' | 'ninera' | 'otro'; joinedAt: number };
export const ROLE_LABEL: Record<Member['role'], string> = { mama: 'Mamá', papa: 'Papá', ninera: 'Niñera', otro: 'Cuidador/a' };

export type Baseline = {
  wake: string; // "09:00"
  naps: string[]; // ["12:00", ...]
  napLength: string; // "30–40 min"
  bedtime: string; // "20:00–21:00"
  wakings: string; // texto libre
};

export type Family = {
  babyName: string;
  birth: string; // YYYY-MM-DD
  weightKg?: number;
  feeding: string;
  sleepPlace: string;
  settling: string;
  baseline: Baseline;
  members: Record<string, Member>;
  legacyNames?: Record<string, string>; // personas de un respaldo importado
  createdAt: number;
  createdBy: string;
};

export type ProgramState = {
  startDate: string | null; // día 1
  status: 'activo' | 'pausado' | 'sin-empezar' | 'completo';
  currentDay: number;
  pauseReason?: string;
  log: { at: number; by: string; what: string }[];
};

export type DayProgress = {
  checks: Record<string, boolean>;
  result?: string;
  reflection?: string;
  decision?: 'avanzar' | 'repetir' | 'pausar';
  done?: boolean;
  updatedAt: number;
  updatedBy: string;
};

export type Routine = {
  id: string;
  name: string;
  kind: 'noche' | 'siesta';
  steps: { id: string; text: string }[];
  order: number;
  updatedAt: number;
};

export type RoutineRun = { checked: Record<string, boolean>; by: string; updatedAt: number };

export type Task = {
  id: string;
  title: string;
  assignee: string | null;
  due?: string; // YYYY-MM-DD
  done: boolean;
  createdBy: string;
  createdAt: number;
};

export type Shift = {
  id: string;
  caregiver: string;
  from: string; // HH:MM
  to: string;
  days: number[]; // 0 = domingo
  label?: string;
};

export type Note = { id: string; text: string; by: string; at: number; pinned?: boolean };

export type Prefs = {
  nightMode: 'auto' | 'on' | 'off';
  nightFrom: string; // "20:00"
  nightTo: string; // "07:00"
  read: Record<string, number>;
  favorites: Record<string, boolean>;
  notify: Record<string, boolean>;
  quietFrom: string;
  quietTo: string;
  tourSeen?: number; // cuándo vio el recorrido de bienvenida
};

export const DEFAULT_PREFS: Prefs = {
  nightMode: 'auto',
  nightFrom: '20:00',
  nightTo: '07:00',
  read: {},
  favorites: {},
  notify: { cansancio: true, rutina: true, abierto: true, programa: true, relevo: true, resumen: true, pareja: false, comidas: true, salud: true },
  quietFrom: '22:00',
  quietTo: '07:00',
};

/** Campos que pueden tener una o varias opciones (registros viejos guardan texto) */
export function asList(v: string | string[] | undefined | null): string[] {
  return Array.isArray(v) ? v.filter(Boolean) : v ? [v] : [];
}
export function asText(v: string | string[] | undefined | null, sep = ' + '): string {
  return asList(v).join(sep);
}
