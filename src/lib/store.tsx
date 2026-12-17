// Estado compartido de la familia, sincronizado en tiempo real con la base de
// datos (Supabase). Cada documento es un registro; las escrituras fallidas
// por falta de conexión quedan en una cola temporal y se reintentan.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { newId, type DB, type UserNS } from './backend';
import {
  DEFAULT_PREFS,
  type DayProgress,
  type Family,
  type Note,
  type Prefs,
  type ProgramState,
  type Routine,
  type RoutineRun,
  type Shift,
  type SleepEvent,
  type Task,
} from './model';
import { monthKey, prevMonth, todayKey, addDays } from './time';

type Outbox = { op: 'set' | 'update' | 'delete'; path: string; data?: any; at: number }[];
const OUTBOX = 'nn-outbox';

export type Store = {
  status: 'loading' | 'ready' | 'no-db' | 'error';
  stale: boolean;
  mock: boolean;
  me: string | null;
  canWrite: boolean | null;
  readOnly: boolean;
  isOwner: boolean;
  family: Family | null;
  familyLoaded: boolean;
  events: SleepEvent[];
  months: string[];
  program: ProgramState | null;
  days: Record<string, DayProgress>;
  routines: Routine[];
  runs: Record<string, RoutineRun>;
  tasks: Task[];
  shifts: Shift[];
  notes: Note[];
  prefs: Prefs;
  prefsLoaded: boolean;
  online: boolean;
  pending: number;
  error: string | null;
  name: (id?: string | null) => string;
  // acciones
  saveEvent: (ev: Partial<SleepEvent> & Pick<SleepEvent, 'kind' | 'start'>, what?: string) => Promise<SleepEvent>;
  deleteEvent: (ev: SleepEvent) => Promise<void>;
  restoreEvent: (ev: SleepEvent) => Promise<void>;
  loadMonth: (m: string) => void;
  setFamily: (f: Family) => Promise<void>;
  patchFamily: (p: Partial<Family>) => Promise<void>;
  setProgram: (p: ProgramState) => Promise<void>;
  setDay: (n: number, p: Partial<DayProgress>) => Promise<void>;
  saveRoutine: (r: Routine) => Promise<void>;
  deleteRoutine: (id: string) => Promise<void>;
  toggleRun: (routineId: string, stepId: string, date?: string) => Promise<void>;
  saveTask: (t: Task) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  saveShift: (s: Shift) => Promise<void>;
  deleteShift: (id: string) => Promise<void>;
  saveNote: (n: Note) => Promise<void>;
  deleteNote: (id: string) => Promise<void>;
  setPrefs: (p: Partial<Prefs>) => Promise<void>;
  exportAll: () => Promise<any>;
  wipeAll: () => Promise<number>;
  importAll: (data: any) => Promise<number>;
  // acceso genérico para secciones nuevas (comidas, salud)
  db: DB | null;
  put: (path: string, data: any) => Promise<void>;
  remove: (path: string) => Promise<void>;
};

const Ctx = createContext<Store | null>(null);
export const useStore = () => {
  const s = useContext(Ctx);
  if (!s) throw new Error('Store fuera de contexto');
  return s;
};

const strip = <T extends object>(o: T): any => JSON.parse(JSON.stringify(o));

export type Backend = { db: DB; user: UserNS; mock: boolean };

export function StoreProvider({ children, backend }: { children: ReactNode; backend: Backend }) {
  const dbRef = useRef<DB | null>(null);
  const userRef = useRef<UserNS | null>(null);
  const [status, setStatus] = useState<Store['status']>('loading');
  const [stale, setStale] = useState(false);
  const [mock, setMock] = useState(false);
  const [me, setMe] = useState<string | null>(null);
  const [canWrite, setCanWrite] = useState<boolean | null>(null);
  const [readOnly, setReadOnly] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [family, setFam] = useState<Family | null>(null);
  const [familyLoaded, setFamilyLoaded] = useState(false);
  const [byMonth, setByMonth] = useState<Record<string, SleepEvent[]>>({});
  const [months, setMonths] = useState<string[]>(() => {
    const m = monthKey(Date.now());
    return [prevMonth(m), m];
  });
  const [program, setProg] = useState<ProgramState | null>(null);
  const [days, setDays] = useState<Record<string, DayProgress>>({});
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [runs, setRuns] = useState<Record<string, RoutineRun>>({});
  const [tasks, setTasks] = useState<Task[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [prefs, setPrefsState] = useState<Prefs>(DEFAULT_PREFS);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const [pending, setPending] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});

  // --- cola de escrituras pendientes ---------------------------------------
  const readOutbox = (): Outbox => {
    try {
      return JSON.parse(localStorage.getItem(OUTBOX) || '[]');
    } catch {
      return [];
    }
  };
  const writeOutbox = (o: Outbox) => {
    try {
      localStorage.setItem(OUTBOX, JSON.stringify(o));
    } catch {
      /* sin almacenamiento local: la escritura queda solo en memoria */
    }
    setPending(o.length);
  };

  const apply = async (db: DB, w: Outbox[number]) => {
    const r = db.doc(w.path);
    if (w.op === 'set') await r.set(w.data);
    else if (w.op === 'update') await r.update(w.data);
    else await r.delete();
  };

  const flushing = useRef(false);
  const flush = useCallback(async () => {
    const db = dbRef.current;
    if (!db || flushing.current) return;
    flushing.current = true;
    try {
      let o = readOutbox();
      while (o.length) {
        try {
          await apply(db, o[0]);
        } catch (e: any) {
          if (e?.code === 'invalid_argument') {
            /* inválida: se descarta para no bloquear la cola */
          } else break;
        }
        o = o.slice(1);
        writeOutbox(o);
      }
    } finally {
      flushing.current = false;
    }
  }, []);

  const write = useCallback(
    async (op: 'set' | 'update' | 'delete', path: string, data?: any) => {
      const db = dbRef.current;
      if (!db) throw new Error('La base de datos no está disponible.');
      const w = { op, path, data: data ? strip(data) : undefined, at: Date.now() };
      if (readOutbox().length) {
        writeOutbox([...readOutbox(), w]);
        void flush();
        return;
      }
      try {
        await apply(db, w);
      } catch (e: any) {
        if (e?.code === 'invalid_argument') {
          setReadOnly(true);
          throw new Error('No se pudo guardar: tu usuario no tiene permiso en este espacio familiar.');
        }
        if (e?.code === 'quota_exceeded') throw new Error('La base de datos llegó a su límite. Exportá los datos y eliminá registros antiguos.');
        if (e?.code === 'revoked') throw new Error('Se perdió el acceso a los datos. Recargá la página.');
        // transitorio u offline: a la cola
        writeOutbox([...readOutbox(), w]);
      }
    },
    [flush],
  );

  // --- inicio ----------------------------------------------------------------
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { db, user, mock } = backend;
        if (!alive) return;
        setMock(mock);
        if (!db) {
          setStatus('no-db');
          return;
        }
        dbRef.current = db;
        userRef.current = user;
        const [id, owner, cw] = await Promise.all([user.id(), user.isOwner(), user.can('data.write')]);
        if (!alive) return;
        setMe(id);
        setIsOwner(!!owner);
        setCanWrite(cw);
        if (cw === false) setReadOnly(true);
        setStatus('ready');
        setPending(readOutbox().length);
        void flush();
      } catch (e: any) {
        setError(e?.message || String(e));
        setStatus('error');
      }
    })();
    const on = () => {
      setOnline(true);
      void flush();
    };
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    const t = setInterval(() => void flush(), 20_000);
    return () => {
      alive = false;
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
      clearInterval(t);
    };
  }, [flush]);

  // --- suscripciones -------------------------------------------------------
  const ready = status === 'ready';
  useEffect(() => {
    const db = dbRef.current;
    if (!ready || !db) return;
    const unsubs: (() => void)[] = [];
    const timer = setTimeout(() => setStale(true), 10_000);
    const fresh = (m: { fromCache: boolean }) => {
      if (!m.fromCache) {
        clearTimeout(timer);
        setStale(false);
      }
    };
    const onErr = (e: { code: string; message: string }) => {
      clearTimeout(timer);
      if (e.code === 'revoked') setError('Se perdió la conexión con los datos. Recargá la página para volver a conectar.');
      else setError('No se pudieron leer algunos datos (' + e.code + ').');
    };
    const col = <T,>(path: string, set: (xs: T[]) => void) =>
      unsubs.push(
        db.collection(path).onSnapshot((s) => {
          fresh(s.metadata);
          set(s.docs.map((d) => ({ id: d.id, ...d.data() }) as T));
        }, onErr),
      );
    unsubs.push(
      db.doc('family/profile').onSnapshot((s) => {
        fresh(s.metadata);
        if (s.exists || !s.metadata.fromCache) {
          setFam(s.exists ? (s.data() as Family) : null);
          setFamilyLoaded(true);
        }
      }, onErr),
    );
    unsubs.push(
      db.doc('program/state').onSnapshot((s) => {
        fresh(s.metadata);
        setProg(s.exists ? (s.data() as ProgramState) : null);
      }, onErr),
    );
    unsubs.push(
      db.collection('programDays').onSnapshot((s) => {
        fresh(s.metadata);
        setDays(Object.fromEntries(s.docs.map((d) => [d.id, d.data() as DayProgress])));
      }, onErr),
    );
    col<Routine>('routines', (xs) => setRoutines(xs.sort((a, b) => a.order - b.order)));
    const since = addDays(todayKey(), -35);
    unsubs.push(
      db
        .collection('routineRuns')
        .where('date', '>=', since)
        .onSnapshot((s) => {
          fresh(s.metadata);
          setRuns(Object.fromEntries(s.docs.map((d) => [d.id, d.data() as RoutineRun])));
        }, onErr),
    );
    col<Task>('tasks', (xs) => setTasks(xs.sort((a, b) => a.createdAt - b.createdAt)));
    col<Shift>('shifts', setShifts);
    col<Note>('notes', (xs) => setNotes(xs.sort((a, b) => b.at - a.at)));
    return () => {
      clearTimeout(timer);
      unsubs.forEach((u) => u());
    };
  }, [ready]);

  // eventos: una suscripción por mes cargado
  const monthsKey = months.join(',');
  useEffect(() => {
    const db = dbRef.current;
    if (!ready || !db) return;
    const unsubs = months.map((m) =>
      db.collection(`months/${m}/events`).onSnapshot(
        (s) => setByMonth((prev) => ({ ...prev, [m]: s.docs.map((d) => ({ ...(d.data() as SleepEvent), id: d.id })) })),
        (e) => setError('No se pudieron leer los registros de ' + m + ' (' + e.code + ').'),
      ),
    );
    return () => unsubs.forEach((u) => u());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, monthsKey]);

  // preferencias personales (privadas de cada persona)
  useEffect(() => {
    const db = dbRef.current;
    if (!ready || !db || !me) return;
    return db.doc(`data/users/${me}/prefs`).onSnapshot((s) => {
      if (s.exists) {
        const d = s.data() as Prefs;
        setPrefsState({ ...DEFAULT_PREFS, ...d, notify: { ...DEFAULT_PREFS.notify, ...(d.notify || {}) } });
      }
      setPrefsLoaded(true);
    });
  }, [ready, me]);

  // nombres para mostrar: apodo elegido en la familia, si no el de Claude
  const memberIds = useMemo(() => Object.keys(family?.members || {}), [family]);
  useEffect(() => {
    const u = userRef.current;
    if (!u || !memberIds.length) return;
    u.profiles(memberIds).then((ps) => setNames(Object.fromEntries(Object.entries(ps).map(([k, v]) => [k, v.name])))).catch(() => {});
  }, [memberIds]);
  const name = useCallback(
    (id?: string | null) => {
      if (!id) return '—';
      return family?.members?.[id]?.nickname || family?.legacyNames?.[id] || names[id] || 'Otra persona';
    },
    [family, names],
  );

  const events = useMemo(() => {
    const all = Object.values(byMonth).flat();
    const seen = new Map<string, SleepEvent>();
    for (const e of all) seen.set(e.id, e);
    return [...seen.values()].sort((a, b) => a.start - b.start);
  }, [byMonth]);

  // --- acciones --------------------------------------------------------------
  const who = me || 'anon';

  const saveEvent: Store['saveEvent'] = async (ev, what) => {
    const now = Date.now();
    const prev = ev.id ? events.find((e) => e.id === ev.id) : undefined;
    const full: SleepEvent = {
      ...(prev || {}),
      ...ev,
      id: ev.id || newId(),
      end: ev.end === undefined ? (prev?.end ?? null) : ev.end,
      by: prev?.by || who,
      createdAt: prev?.createdAt || now,
      updatedAt: now,
      updatedBy: who,
      history: [...(prev?.history || []), { at: now, by: who, what: what || (prev ? 'editó' : 'creó') }].slice(-30),
    } as SleepEvent;
    if (!full.caregiver) full.caregiver = who;
    const m = monthKey(full.start);
    // optimista
    setByMonth((p) => {
      const o = { ...p };
      for (const k of Object.keys(o)) o[k] = o[k].filter((e) => e.id !== full.id);
      o[m] = [...(o[m] || []), full];
      return o;
    });
    if (prev && monthKey(prev.start) !== m) await write('delete', `months/${monthKey(prev.start)}/events/${prev.id}`);
    await write('set', `months/${m}/events/${full.id}`, full);
    return full;
  };

  const deleteEvent: Store['deleteEvent'] = async (ev) => {
    await saveEvent({ ...ev, deleted: true }, 'eliminó');
  };
  const restoreEvent: Store['restoreEvent'] = async (ev) => {
    await saveEvent({ ...ev, deleted: false }, 'restauró');
  };

  const loadMonth = (m: string) => setMonths((ms) => (ms.includes(m) ? ms : [...ms, m].sort()));

  const store: Store = {
    db: dbRef.current,
    put: async (path, data) => {
      if (readOnly) throw new Error('Solo lectura');
      await write('set', path, data);
    },
    remove: async (path) => {
      if (readOnly) throw new Error('Solo lectura');
      await write('delete', path);
    },
    status,
    stale,
    mock,
    me,
    canWrite,
    readOnly,
    isOwner,
    family,
    familyLoaded,
    events,
    months,
    program,
    days,
    routines,
    runs,
    tasks,
    shifts,
    notes,
    prefs,
    prefsLoaded,
    online,
    pending,
    error,
    name,
    saveEvent,
    deleteEvent,
    restoreEvent,
    loadMonth,
    setFamily: async (f) => {
      setFam(f);
      await write('set', 'family/profile', f);
    },
    patchFamily: async (p) => {
      if (!family) return;
      const f = { ...family, ...p, members: { ...family.members, ...(p.members || {}) } };
      setFam(f);
      await write('update', 'family/profile', p);
    },
    setProgram: async (p) => {
      setProg(p);
      await write('set', 'program/state', p);
    },
    setDay: async (n, p) => {
      const cur = days[String(n)] || { checks: {}, updatedAt: 0, updatedBy: who };
      const next = { ...cur, ...p, updatedAt: Date.now(), updatedBy: who };
      setDays((d) => ({ ...d, [String(n)]: next }));
      await write('set', `programDays/${n}`, next);
    },
    saveRoutine: async (r) => {
      setRoutines((rs) => [...rs.filter((x) => x.id !== r.id), r].sort((a, b) => a.order - b.order));
      await write('set', `routines/${r.id}`, { ...r, updatedAt: Date.now() });
    },
    deleteRoutine: async (id) => {
      setRoutines((rs) => rs.filter((x) => x.id !== id));
      await write('delete', `routines/${id}`);
    },
    toggleRun: async (routineId, stepId, date = todayKey()) => {
      const key = `${date}__${routineId}`;
      const cur = runs[key] || { checked: {}, by: who, updatedAt: 0 };
      const next = { ...cur, date, routineId, checked: { ...cur.checked, [stepId]: !cur.checked[stepId] }, by: who, updatedAt: Date.now() };
      setRuns((r) => ({ ...r, [key]: next }));
      await write('set', `routineRuns/${key}`, next);
    },
    saveTask: async (t) => {
      setTasks((ts) => [...ts.filter((x) => x.id !== t.id), t]);
      await write('set', `tasks/${t.id}`, t);
    },
    deleteTask: async (id) => {
      setTasks((ts) => ts.filter((x) => x.id !== id));
      await write('delete', `tasks/${id}`);
    },
    saveShift: async (s) => {
      setShifts((ss) => [...ss.filter((x) => x.id !== s.id), s]);
      await write('set', `shifts/${s.id}`, s);
    },
    deleteShift: async (id) => {
      setShifts((ss) => ss.filter((x) => x.id !== id));
      await write('delete', `shifts/${id}`);
    },
    saveNote: async (n) => {
      setNotes((ns) => [n, ...ns.filter((x) => x.id !== n.id)].sort((a, b) => b.at - a.at));
      await write('set', `notes/${n.id}`, n);
    },
    deleteNote: async (id) => {
      setNotes((ns) => ns.filter((x) => x.id !== id));
      await write('delete', `notes/${id}`);
    },
    setPrefs: async (p) => {
      const next = { ...prefs, ...p };
      setPrefsState(next);
      if (me) await write('set', `data/users/${me}/prefs`, next);
    },
    exportAll: async () => {
      const db = dbRef.current;
      if (!db) return null;
      const all: SleepEvent[] = [];
      // recorre los meses desde el nacimiento hasta hoy
      let m = monthKey(Date.now());
      const stop = family?.birth?.slice(0, 7) || m;
      for (let i = 0; i < 60; i++) {
        const s = await db.collection(`months/${m}/events`).get();
        all.push(...s.docs.map((d) => ({ ...(d.data() as SleepEvent), id: d.id })));
        if (m <= stop) break;
        m = prevMonth(m);
      }
      return {
        exportedAt: new Date().toISOString(),
        app: 'Nuestras noches',
        family,
        program,
        programDays: days,
        routines,
        routineRuns: runs,
        tasks,
        shifts,
        notes,
        events: all.sort((a, b) => a.start - b.start),
      };
    },
    importAll: async (data: any) => {
      if (!data || data.app !== 'Nuestras noches' || !Array.isArray(data.events)) throw new Error('El archivo no es un respaldo de Nuestras noches.');
      if (!family || !me) throw new Error('Primero creá el espacio familiar.');
      let n = 0;
      // personas: se reconocen por el nombre elegido; las demás quedan como nombres históricos
      const alias: Record<string, string> = {};
      const legacy: Record<string, string> = { ...(family.legacyNames || {}) };
      const mine = Object.entries(family.members);
      for (const [oldId, m] of Object.entries<any>(data.family?.members || {})) {
        const hit = mine.find(([, x]) => x.nickname.trim().toLowerCase() === String(m.nickname || '').trim().toLowerCase());
        if (hit) alias[oldId] = hit[0];
        else legacy[oldId] = m.nickname;
      }
      const map = (id?: string) => (id && alias[id]) || id;
      const f = data.family || {};
      await write('set', 'family/profile', {
        ...family,
        babyName: f.babyName || family.babyName,
        birth: f.birth || family.birth,
        weightKg: f.weightKg ?? family.weightKg,
        feeding: f.feeding || family.feeding,
        sleepPlace: f.sleepPlace || family.sleepPlace,
        settling: f.settling || family.settling,
        baseline: f.baseline || family.baseline,
        legacyNames: legacy,
      });
      for (const e of data.events as SleepEvent[]) {
        const ev = { ...e, by: map(e.by)!, caregiver: map(e.caregiver), to: map(e.to), updatedBy: map(e.updatedBy)!, history: (e.history || []).map((h) => ({ ...h, by: map(h.by)! })) };
        await write('set', `months/${monthKey(ev.start)}/events/${ev.id}`, ev);
        n++;
      }
      if (data.program) await write('set', 'program/state', data.program);
      for (const [k, v] of Object.entries<any>(data.programDays || {})) await write('set', `programDays/${k}`, { ...v, updatedBy: map(v.updatedBy) });
      if (Array.isArray(data.routines) && data.routines.length) {
        for (const r of routines) await write('delete', `routines/${r.id}`);
        for (const r of data.routines) await write('set', `routines/${r.id}`, r);
      }
      for (const [k, v] of Object.entries<any>(data.routineRuns || {})) await write('set', `routineRuns/${k}`, { ...v, by: map(v.by) });
      for (const t of data.tasks || []) await write('set', `tasks/${t.id}`, { ...t, assignee: map(t.assignee) ?? null, createdBy: map(t.createdBy) });
      for (const x of data.shifts || []) await write('set', `shifts/${x.id}`, { ...x, caregiver: map(x.caregiver) });
      for (const x of data.notes || []) await write('set', `notes/${x.id}`, { ...x, by: map(x.by) });
      // los meses importados quedan visibles
      const ms = [...new Set((data.events as SleepEvent[]).map((e) => monthKey(e.start)))];
      setMonths((p) => [...new Set([...p, ...ms])].sort());
      return n;
    },
    wipeAll: async () => {
      const db = dbRef.current;
      if (!db) return 0;
      let n = 0;
      const del = async (path: string) => {
        await db.doc(path).delete();
        n++;
      };
      let m = monthKey(Date.now());
      const stop = family?.birth?.slice(0, 7) || m;
      for (let i = 0; i < 60; i++) {
        const s = await db.collection(`months/${m}/events`).get();
        for (const d of s.docs) await del(`months/${m}/events/${d.id}`);
        if (m <= stop) break;
        m = prevMonth(m);
      }
      for (const c of ['programDays', 'routines', 'routineRuns', 'tasks', 'shifts', 'notes']) {
        const s = await db.collection(c).get();
        for (const d of s.docs) await del(`${c}/${d.id}`);
      }
      await del('program/state');
      await del('family/profile');
      setByMonth({});
      return n;
    },
  };

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}
