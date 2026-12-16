// Suscripción en vivo a una colección de documentos de la familia.
import { useEffect, useState } from 'react';
import { useStore } from './store';

export function useCol<T extends { id: string }>(path: string, sort?: (a: T, b: T) => number): T[] {
  const { db, status } = useStore();
  const [xs, setXs] = useState<T[]>([]);
  useEffect(() => {
    if (!db || status !== 'ready') return;
    return db.collection(path).onSnapshot((s) => {
      const list = s.docs.map((d) => ({ ...d.data(), id: d.id }) as T);
      setXs(sort ? list.sort(sort) : list);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, status, path]);
  return xs;
}
