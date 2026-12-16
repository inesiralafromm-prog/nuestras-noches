// Capa de datos con forma de "documentos" (ruta → objeto) y suscripciones en
// tiempo real. Dos orígenes posibles:
//  - Supabase (producción): una fila por documento en la tabla `docs`, con
//    permisos por familia (RLS) y cambios en vivo por Realtime.
//  - Respaldo local SOLO para desarrollo y pruebas, cuando no hay Supabase
//    configurado: localStorage + BroadcastChannel (dos pestañas = dos personas).
import type { SupabaseClient } from '@supabase/supabase-js';

export type Snap = { id: string; exists: boolean; data(): any; metadata: { fromCache: boolean; hasPendingWrites: boolean } };
export type QSnap = { docs: Snap[]; size: number; empty: boolean; metadata: { fromCache: boolean; hasPendingWrites: boolean } };
export type DbErr = { code: string; message: string };
export type DocRef = {
  id: string;
  path: string;
  get(): Promise<Snap>;
  set(d: Record<string, unknown>): Promise<void>;
  update(d: Record<string, unknown>): Promise<void>;
  delete(): Promise<void>;
  onSnapshot(n: (s: Snap) => void, e?: (e: DbErr) => void): () => void;
  collection(p: string): ColRef;
};
export type Query = {
  where(f: string, op: string, v: unknown): Query;
  orderBy(f: string, d?: 'asc' | 'desc'): Query;
  limit(n: number): Query;
  get(): Promise<QSnap>;
  onSnapshot(n: (s: QSnap) => void, e?: (e: DbErr) => void): () => void;
};
export type ColRef = Query & { path: string; doc(id?: string): DocRef; add(d: Record<string, unknown>): Promise<DocRef> };
export type DB = { doc(p: string): DocRef; collection(p: string): ColRef };
export type Profile = { id: string; name: string; avatarUrl: string; color: string; guest: boolean };
export type UserNS = {
  id(): Promise<string | null>;
  isOwner(): Promise<boolean>;
  can(c: string): Promise<boolean | null>;
  profiles(ids: string[]): Promise<Record<string, Profile>>;
};

const rid = () => Math.random().toString(36).slice(2, 12) + Date.now().toString(36).slice(-4);
export const newId = rid;

const merge = (a: any, b: any): any => {
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    const o = { ...a };
    for (const k of Object.keys(b)) o[k] = merge(a[k], b[k]);
    return o;
  }
  return b;
};

// ---------------------------------------------------------------------------
// Motor en memoria: consultas y suscripciones sobre un mapa ruta → datos.

type Remote = {
  set(path: string, data: any): Promise<void>;
  delete(path: string): Promise<void>;
};

export class MemDb {
  rows = new Map<string, any>();
  loaded = false;
  private listeners = new Set<() => void>();
  private remote: Remote;
  constructor(remote: Remote) {
    this.remote = remote;
  }
  notify() {
    queueMicrotask(() => this.listeners.forEach((l) => l()));
  }
  put(path: string, data: any) {
    if (data === undefined) this.rows.delete(path);
    else this.rows.set(path, data);
    this.notify();
  }
  private snap(path: string): Snap {
    const v = this.rows.get(path);
    const meta = { fromCache: !this.loaded, hasPendingWrites: false };
    return { id: path.split('/').pop()!, exists: v !== undefined, data: () => (v === undefined ? undefined : structuredClone(v)), metadata: meta };
  }
  private listen(f: () => void) {
    this.listeners.add(f);
    setTimeout(f, 0);
    return () => void this.listeners.delete(f);
  }
  docRef = (path: string): DocRef => ({
    id: path.split('/').pop()!,
    path,
    get: async () => this.snap(path),
    set: async (d) => {
      const v = structuredClone(d);
      await this.remote.set(path, v);
      this.put(path, v);
    },
    update: async (d) => {
      const cur = this.rows.get(path);
      if (cur === undefined) throw { code: 'not_found', message: 'no existe' };
      const v = merge(cur, structuredClone(d));
      await this.remote.set(path, v);
      this.put(path, v);
    },
    delete: async () => {
      await this.remote.delete(path);
      this.put(path, undefined);
    },
    onSnapshot: (n) => this.listen(() => n(this.snap(path))),
    collection: (p) => this.colRef(`${path}/${p}`),
  });
  private query = (path: string, filters: [string, string, any][], ord?: [string, string], lim?: number): Query => {
    const run = (): QSnap => {
      const depth = path.split('/').length + 1;
      let ds = [...this.rows.keys()].filter((k) => k.startsWith(path + '/') && k.split('/').length === depth).map((k) => this.snap(k));
      ds = ds.filter((d) =>
        filters.every(([f, op, v]) => {
          const x = d.data()[f];
          switch (op) {
            case '==': return x === v;
            case '!=': return x !== v;
            case '<': return x < v;
            case '<=': return x <= v;
            case '>': return x > v;
            case '>=': return x >= v;
            case 'in': return (v as any[]).includes(x);
            default: return true;
          }
        }),
      );
      if (ord) ds.sort((a, b) => (a.data()[ord[0]] > b.data()[ord[0]] ? 1 : -1) * (ord[1] === 'desc' ? -1 : 1));
      if (lim) ds = ds.slice(0, lim);
      return { docs: ds, size: ds.length, empty: !ds.length, metadata: { fromCache: !this.loaded, hasPendingWrites: false } };
    };
    return {
      where: (f, op, v) => this.query(path, [...filters, [f, op, v]], ord, lim),
      orderBy: (f, d = 'asc') => this.query(path, filters, [f, d], lim),
      limit: (n) => this.query(path, filters, ord, n),
      get: async () => run(),
      onSnapshot: (n) => this.listen(() => n(run())),
    };
  };
  colRef = (path: string): ColRef => ({
    ...this.query(path, []),
    path,
    doc: (id) => this.docRef(`${path}/${id || rid()}`),
    add: async (d) => {
      const r = this.docRef(`${path}/${rid()}`);
      await r.set(d);
      return r;
    },
  });
  get db(): DB {
    return { doc: this.docRef, collection: this.colRef };
  }
}

// ---------------------------------------------------------------------------
// Supabase

const pgErr = (e: any): DbErr => {
  const c = String(e?.code || '');
  // 42501 = sin permiso (RLS). Lo tratamos como "solo lectura".
  if (c === '42501' || /row-level security/i.test(e?.message || '')) return { code: 'invalid_argument', message: e.message };
  if (c === 'PGRST301' || /JWT/i.test(e?.message || '')) return { code: 'revoked', message: e.message };
  return { code: 'unavailable', message: e?.message || 'Sin conexión' };
};

export async function supabaseBackend(sb: SupabaseClient, familyId: string, uid: string, ownerId: string): Promise<{ db: DB; user: UserNS; mem: MemDb; close: () => void }> {
  const mem = new MemDb({
    async set(path, data) {
      const { error } = await sb.from('docs').upsert({ family_id: familyId, path, data, updated_at: new Date().toISOString(), updated_by: uid });
      if (error) throw pgErr(error);
    },
    async delete(path) {
      const { error } = await sb.from('docs').delete().eq('family_id', familyId).eq('path', path);
      if (error) throw pgErr(error);
    },
  });

  // copia local para abrir sin conexión (IndexedDB, solo como caché)
  const cached = await idbGet(`docs:${familyId}`);
  if (cached) for (const [p, d] of cached as [string, any][]) mem.rows.set(p, d);
  mem.notify();

  const loadAll = async () => {
    const rows: [string, any][] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from('docs').select('path,data').eq('family_id', familyId).order('path').range(from, from + 999);
      if (error) throw pgErr(error);
      for (const r of data || []) rows.push([r.path, r.data]);
      if (!data || data.length < 1000) break;
    }
    mem.rows = new Map(rows);
    mem.loaded = true;
    mem.notify();
    void idbSet(`docs:${familyId}`, rows);
  };

  let persistT: any = null;
  const persistSoon = () => {
    clearTimeout(persistT);
    persistT = setTimeout(() => void idbSet(`docs:${familyId}`, [...mem.rows.entries()]), 1500);
  };

  const channel = sb
    .channel(`docs:${familyId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'docs', filter: `family_id=eq.${familyId}` }, (p: any) => {
      if (p.eventType === 'DELETE') {
        if (p.old?.path && (!p.old.family_id || p.old.family_id === familyId)) mem.put(p.old.path, undefined);
      } else if (p.new?.path) mem.put(p.new.path, p.new.data);
      persistSoon();
    })
    .subscribe((st) => {
      // al (re)conectar, recargamos todo para no perder cambios hechos mientras tanto
      if (st === 'SUBSCRIBED') void loadAll().catch(() => {});
    });

  const onVis = () => document.visibilityState === 'visible' && void loadAll().catch(() => {});
  document.addEventListener('visibilitychange', onVis);
  await loadAll().catch(() => {
    /* sin conexión: seguimos con la copia local */
  });

  let memberCache: Record<string, Profile> | null = null;
  const user: UserNS = {
    id: async () => uid,
    isOwner: async () => uid === ownerId,
    can: async () => true,
    profiles: async (ids) => {
      if (!memberCache || ids.some((i) => !memberCache![i])) {
        const { data } = await sb.from('members').select('user_id,name').eq('family_id', familyId);
        memberCache = Object.fromEntries((data || []).map((m) => [m.user_id, { id: m.user_id, name: m.name, avatarUrl: '', color: '#A5B5A1', guest: false }]));
      }
      return Object.fromEntries(ids.filter((i) => memberCache![i]).map((i) => [i, memberCache![i]]));
    },
  };
  return {
    db: mem.db,
    user,
    mem,
    close: () => {
      document.removeEventListener('visibilitychange', onVis);
      void sb.removeChannel(channel);
    },
  };
}

// ---------------------------------------------------------------------------
// Respaldo local para desarrollo

const KEY = 'nn-dev-db';
export function localBackend(): { db: DB; user: UserNS } {
  const uid = new URLSearchParams(location.search).get('as') || 'u_dev_ines';
  const read = () => {
    try {
      return JSON.parse(localStorage.getItem(KEY) || '{}');
    } catch {
      return {};
    }
  };
  let chan: BroadcastChannel | null = null;
  const mem: MemDb = new MemDb({
    async set(path, data) {
      const s = read();
      s[path] = data;
      localStorage.setItem(KEY, JSON.stringify(s));
      chan?.postMessage('x');
    },
    async delete(path) {
      const s = read();
      delete s[path];
      localStorage.setItem(KEY, JSON.stringify(s));
      chan?.postMessage('x');
    },
  });
  const reload = () => {
    mem.rows = new Map(Object.entries(read()));
    mem.loaded = true;
    mem.notify();
  };
  reload();
  try {
    chan = new BroadcastChannel('nn-dev');
    chan.onmessage = reload;
  } catch {
    chan = null;
  }
  const names: Record<string, string> = { u_dev_ines: 'Mamá (prueba)', u_dev_fede: 'Papá (prueba)' };
  const user: UserNS = {
    id: async () => uid,
    isOwner: async () => uid === 'u_dev_ines',
    can: async () => true,
    profiles: async (ids) => Object.fromEntries(ids.map((i) => [i, { id: i, name: names[i] || '', avatarUrl: '', color: '#A5B5A1', guest: false }])),
  };
  return { db: mem.db, user };
}

// ---------------------------------------------------------------------------
// IndexedDB mínimo (caché sin conexión)

function idb(): Promise<IDBDatabase | null> {
  return new Promise((res) => {
    try {
      const r = indexedDB.open('nuestras-noches', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(null);
    } catch {
      res(null);
    }
  });
}
export async function idbGet(k: string): Promise<unknown> {
  const d = await idb();
  if (!d) return undefined;
  return new Promise((res) => {
    const q = d.transaction('kv').objectStore('kv').get(k);
    q.onsuccess = () => res(q.result);
    q.onerror = () => res(undefined);
  });
}
export async function idbSet(k: string, v: unknown): Promise<void> {
  const d = await idb();
  if (!d) return;
  await new Promise<void>((res) => {
    const t = d.transaction('kv', 'readwrite');
    t.objectStore('kv').put(v, k);
    t.oncomplete = () => res();
    t.onerror = () => res();
  });
}
export async function idbClear(): Promise<void> {
  const d = await idb();
  if (!d) return;
  await new Promise<void>((res) => {
    const t = d.transaction('kv', 'readwrite');
    t.objectStore('kv').clear();
    t.oncomplete = () => res();
    t.onerror = () => res();
  });
}
