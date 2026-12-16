// Cliente de Supabase. La URL y la clave "anon" son públicas por diseño: los
// permisos reales los imponen las políticas RLS de la base (cada persona solo
// lee y escribe los datos de su propia familia). Nunca va acá la clave
// service_role ni la clave privada de las notificaciones.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createContext, useContext } from 'react';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const VAPID_PUBLIC_KEY = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined) || '';

export const sb: SupabaseClient | null = url && key ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }) : null;

export type Session = {
  mode: 'supabase' | 'local';
  uid: string;
  email: string;
  familyId: string;
  inviteCode: string;
  ownerId: string;
  signOut: () => Promise<void>;
};

export const SessionCtx = createContext<Session | null>(null);
export const useSession = () => useContext(SessionCtx);
