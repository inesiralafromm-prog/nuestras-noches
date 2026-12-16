// Notificaciones push (Web Push). El navegador entrega una "suscripción" que
// guardamos en Supabase; el envío lo hace una Edge Function con la clave
// privada VAPID, que vive solo en el servidor.
import { sb, VAPID_PUBLIC_KEY } from './supabase';

export type PushState = 'no-config' | 'unsupported' | 'need-install' | 'denied' | 'off' | 'on';

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;

export async function registerSW(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return null;
  try {
    return await navigator.serviceWorker.register('./sw.js', { scope: './' });
  } catch {
    return null;
  }
}

async function reg(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration('./')) || (await registerSW());
}

export async function pushState(): Promise<PushState> {
  if (!sb || !VAPID_PUBLIC_KEY) return 'no-config';
  if (isIOS() && !isStandalone()) return 'need-install';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const r = await reg();
  const sub = await r?.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

const b64 = (s: string) => {
  const p = '='.repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + p).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
};

export async function enablePush(familyId: string): Promise<PushState> {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'off';
  const r = await reg();
  if (!r) return 'unsupported';
  await navigator.serviceWorker.ready;
  let sub = await r.pushManager.getSubscription();
  if (!sub) sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(VAPID_PUBLIC_KEY) });
  const json = sub.toJSON();
  const { error } = await sb!.from('push_subscriptions').upsert({ endpoint: json.endpoint, family_id: familyId, subscription: json, user_agent: navigator.userAgent.slice(0, 200) });
  if (error) throw new Error('No se pudo guardar la suscripción: ' + error.message);
  return 'on';
}

export async function disablePush(): Promise<void> {
  const r = await reg();
  const sub = await r?.pushManager.getSubscription();
  if (sub) {
    await sb?.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
    await sub.unsubscribe();
  }
}

/** Pide al servidor que mande una notificación de prueba a mis dispositivos */
export async function testPush(): Promise<number> {
  const { data, error } = await sb!.functions.invoke('notify', { body: { type: 'test' } });
  if (error) throw new Error('El servidor no pudo enviar la prueba.');
  return (data as any)?.sent ?? 0;
}

/** Al abrir la app: si este celular tiene una suscripción activa, la vuelve a
 *  guardar en el servidor (iPhone puede cambiarla sin avisar). */
export async function syncPush(familyId: string): Promise<void> {
  try {
    if (!sb || !('Notification' in window) || Notification.permission !== 'granted') return;
    const r = await reg();
    const sub = await r?.pushManager.getSubscription();
    if (!sub) return;
    const json = sub.toJSON();
    await sb.from('push_subscriptions').upsert({ endpoint: json.endpoint, family_id: familyId, subscription: json, user_agent: navigator.userAgent.slice(0, 200) });
  } catch {
    /* sin conexión: se reintenta la próxima vez */
  }
}
