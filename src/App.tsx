import { useEffect, useState } from 'react';
import { StoreProvider, useStore } from './lib/store';
import { Gate } from './Gate';
import { Icon, Sheet, Toaster } from './components/ui';
import { Health } from './screens/Health';
import { Food, MealHost } from './screens/Food';
import { Review } from './screens/Review';
import { QuickLog } from './screens/QuickLog';
import { Onboarding } from './screens/Onboarding';
import { Today } from './screens/Today';
import { Log } from './screens/Log';
import { Plan } from './screens/Plan';
import { Evolution } from './screens/Evolution';
import { Library } from './screens/Library';
import { Settings } from './screens/Settings';
import { NightAssistant } from './screens/NightAssistant';
import { minuteOfDay } from './lib/time';
import { useSession } from './lib/supabase';
import { syncPush } from './lib/push';
import { SleepQuestions } from './components/SleepQuestions';
import { Tour, openTour } from './components/Tour';

export type Route = 'hoy' | 'registro' | 'plan' | 'evolucion' | 'biblioteca' | 'ajustes' | 'noche' | 'comidas' | 'salud' | 'repaso';
const ROUTES: Route[] = ['hoy', 'registro', 'plan', 'evolucion', 'biblioteca', 'ajustes', 'noche', 'comidas', 'salud', 'repaso'];
const MORE: Route[] = ['comidas', 'salud', 'biblioteca', 'ajustes', 'noche', 'repaso'];
const NAV: { r: Route; label: string; icon: string }[] = [
  { r: 'hoy', label: 'Hoy', icon: 'today' },
  { r: 'registro', label: 'Registro', icon: 'list' },
  { r: 'plan', label: 'Mi plan', icon: 'plan' },
  { r: 'evolucion', label: 'Evolución', icon: 'chart' },
  { r: 'biblioteca', label: 'Más', icon: 'grid' },
];

const readHash = (): Route => {
  const h = location.hash.replace('#', '') as Route;
  return ROUTES.includes(h) ? h : 'hoy';
};

export function go(r: Route) {
  if (location.hash !== '#' + r) location.hash = r;
  window.scrollTo({ top: 0 });
}

const toMin = (s: string) => {
  const [h, m] = s.split(':').map(Number);
  return h * 60 + (m || 0);
};
export function isNightTime(from: string, to: string, now = Date.now()) {
  const m = minuteOfDay(now);
  const a = toMin(from);
  const b = toMin(to);
  return a > b ? m >= a || m < b : m >= a && m < b;
}

function Shell() {
  const s = useStore();
  const ses = useSession();
  useEffect(() => {
    if (ses?.familyId) void syncPush(ses.familyId);
  }, [ses?.familyId]);
  const [route, setRoute] = useState<Route>(readHash);
  const [quick, setQuick] = useState(false);
  const [more, setMore] = useState(false);
  useEffect(() => setMore(false), [route]);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const f = () => setRoute(readHash());
    window.addEventListener('hashchange', f);
    const t = setInterval(() => setTick((x) => x + 1), 60_000);
    return () => {
      window.removeEventListener('hashchange', f);
      clearInterval(t);
    };
  }, []);

  const night = s.prefs.nightMode === 'on' || (s.prefs.nightMode === 'auto' && isNightTime(s.prefs.nightFrom, s.prefs.nightTo));
  useEffect(() => {
    document.documentElement.classList.toggle('night', night);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', night ? '#17150f' : '#F7F5EF');
  }, [night, tick]);

  if (s.status === 'loading') return <Splash text="Conectando con los datos de la familia…" />;
  if (s.status === 'error') return <Splash text={`No se pudo iniciar: ${s.error}`} />;
  if (!s.familyLoaded) return <Splash text={s.stale ? 'Los datos todavía no responden. Revisá la conexión; se cargarán solos cuando vuelva.' : 'Cargando registros…'} />;
  if (!s.family || (s.me && !s.family.members?.[s.me])) return <Onboarding />;

  return (
    <div className="mx-auto min-h-screen max-w-3xl pb-32">
      <div className="status-shield" aria-hidden="true" />
      <Status />
      <main key={route} className="fade-in px-5">
        {route === 'hoy' && <Today night={night} onQuick={() => setQuick(true)} />}
        {route === 'registro' && <Log />}
        {route === 'plan' && <Plan />}
        {route === 'evolucion' && <Evolution />}
        {route === 'biblioteca' && <Library />}
        {route === 'ajustes' && <Settings />}
        {route === 'noche' && <NightAssistant />}
        {route === 'comidas' && <Food />}
        {route === 'salud' && <Health />}
        {route === 'repaso' && <Review />}
      </main>

      <SleepQuestions />
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 backdrop-blur" aria-label="Navegación principal">
        <div className="relative mx-auto grid max-w-3xl grid-cols-5 px-2 pt-1.5">
          {NAV.map((n, i) => (
            <button
              key={n.r}
              onClick={() => (i === 4 ? setMore(true) : go(n.r))}
              className={`flex min-h-[54px] flex-col items-center justify-center gap-0.5 px-0.5 text-[13px] font-medium tracking-tight ${(i === 4 ? MORE.includes(route) : route === n.r) ? 'text-forest' : 'text-muted'} ${i === 2 ? 'invisible' : ''}`}
              aria-current={route === n.r ? 'page' : undefined}
              tabIndex={i === 2 ? -1 : 0}
            >
              <Icon name={n.icon} size={22} />
              {n.label}
            </button>
          ))}
          <div className="absolute left-1/2 top-0 flex -translate-x-1/2 -translate-y-5 flex-col items-center">
            <button onClick={() => setQuick(true)} className="grid h-16 w-16 place-items-center rounded-full bg-forest text-on-forest shadow-[0_8px_24px_-8px_rgba(51,72,61,.6)]" aria-label="Registrar un evento">
              <Icon name="plus" size={28} />
            </button>
            <button onClick={() => go('plan')} className={`mt-0.5 text-[13px] font-medium tracking-tight ${route === 'plan' ? 'text-forest' : 'text-muted'}`}>
              Mi plan
            </button>
          </div>
        </div>
      </nav>

      <QuickLog open={quick} onClose={() => setQuick(false)} />
      <Sheet open={more} onClose={() => setMore(false)} title="Más">
        <div className="grid grid-cols-2 gap-3">
          {(
            [
              ['comidas', 'Comidas', 'spoon', 'Lo que va probando, plan y recetas'],
              ['salud', 'Salud', 'heart', 'Consultas, vitaminas y remedios'],
              ['repaso', 'Repaso semanal', 'chart', 'Elegir qué intentar esta semana'],
              ['biblioteca', 'Biblioteca', 'book', 'Artículos con fuentes'],
              ['noche', 'Asistente nocturno', 'moon', '¿Qué está pasando?'],
              ['ajustes', 'Familia y ajustes', 'gear', 'Personas, avisos, datos'],
            ] as const
          ).map(([r, l, ic, sub]) => (
            <button
              key={r}
              className={`card flex min-h-[104px] flex-col items-start justify-between p-4 text-left ${route === r ? 'ring-2 ring-sage' : ''}`}
              onClick={() => {
                setMore(false);
                go(r);
              }}
            >
              <Icon name={ic} />
              <span>
                <span className="block font-semibold leading-tight">{l}</span>
                <span className="block text-xs text-muted">{sub}</span>
              </span>
            </button>
          ))}
        </div>
        <button
          className="btn btn-ghost mt-3 w-full"
          onClick={() => {
            setMore(false);
            openTour();
          }}
        >
          ✨ Cómo usar la app
        </button>
      </Sheet>
      <Tour />
      <MealHost />
      <Toaster />
    </div>
  );
}

/** Indicadores de conexión, cola pendiente y permisos */
function Status() {
  const s = useStore();
  const msgs: { icon: string; text: string; tone?: string }[] = [];
  if (s.mock) msgs.push({ icon: 'alert', text: 'Modo de prueba local: los datos se guardan solo en este navegador.', tone: 'terra' });
  if (!s.online) msgs.push({ icon: 'cloudOff', text: 'Sin conexión. Lo que registres se guarda y se envía al volver.' });
  if (s.pending > 0) msgs.push({ icon: 'cloud', text: `${s.pending} ${s.pending === 1 ? 'registro pendiente' : 'registros pendientes'} de sincronizar.` });
  if (s.stale && s.online) msgs.push({ icon: 'cloudOff', text: 'Los datos pueden no estar al día: la base todavía no respondió.' });
  if (s.readOnly) msgs.push({ icon: 'eye', text: 'Podés ver, pero no registrar. Tu usuario no tiene permiso para registrar en este espacio.' });
  if (s.error) msgs.push({ icon: 'alert', text: s.error, tone: 'terra' });
  if (!msgs.length) return <div className="safe-top" />;
  return (
    <div className="safe-top space-y-1 px-5" role="status">
      {msgs.map((m, i) => (
        <p key={i} className={`flex items-center gap-2 rounded-2xl px-3 py-2 text-[13px] ${m.tone === 'terra' ? 'bg-terra-soft text-terra-ink' : 'bg-sand text-ink'}`}>
          <Icon name={m.icon} size={16} /> {m.text}
        </p>
      ))}
    </div>
  );
}

function Splash({ text }: { text: string }) {
  return (
    <div className="grid min-h-screen place-items-center px-8 text-center">
      <div>
        <Moon size={64} />
        <h1 className="mt-5 font-serif text-4xl text-forest">Nuestras noches</h1>
        <p className="mx-auto mt-3 max-w-xs text-muted">{text}</p>
      </div>
    </div>
  );
}

export function Moon({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="mx-auto">
      <rect width="64" height="64" rx="18" fill="var(--forest)" />
      <path d="M40 14a19 19 0 1 0 10 30 15 15 0 1 1-10-30z" fill="var(--bg)" />
      <circle cx="46" cy="20" r="2" fill="var(--sage)" />
    </svg>
  );
}

export default function App() {
  return (
    <Gate render={(b) => (
      <StoreProvider backend={b}>
        <Shell />
      </StoreProvider>
    )} />
  );
}
