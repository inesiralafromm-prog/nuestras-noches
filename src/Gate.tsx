// Entrada a la app: inicio de sesión con código por correo, elección o
// creación del espacio familiar y conexión con los datos.
import { useEffect, useState, type ReactNode } from 'react';
import { localBackend, supabaseBackend, idbClear } from './lib/backend';
import { sb, SessionCtx, type Session } from './lib/supabase';
import type { Backend } from './lib/store';
import { Moon } from './App';
import { Icon } from './components/ui';

type Phase =
  | { k: 'loading'; text?: string }
  | { k: 'login' }
  | { k: 'recovery'; uid: string; email: string }
  | { k: 'family'; uid: string; email: string }
  | { k: 'ready'; backend: Backend; session: Session; close?: () => void }
  | { k: 'error'; text: string };

const INVITE_PARAM = 'codigo';

export function Gate({ render }: { render: (b: Backend) => ReactNode }) {
  const [phase, setPhase] = useState<Phase>({ k: 'loading' });

  const signOut = async () => {
    if (sb) await sb.auth.signOut();
    await idbClear();
    location.hash = '';
    location.reload();
  };

  const connect = async (uid: string, email: string) => {
    if (!sb) return;
    setPhase({ k: 'loading', text: 'Buscando el espacio familiar…' });
    const { data, error } = await sb.from('members').select('family_id, families(created_by, invite_code)').eq('user_id', uid).limit(1);
    if (error) {
      // sin conexión: intentamos con la última familia conocida
      const last = localStorage.getItem('nn-family');
      if (last) {
        const f = JSON.parse(last);
        return start(uid, email, f.id, f.code, f.owner);
      }
      return setPhase({ k: 'error', text: 'No se pudo conectar. Revisá la conexión y volvé a intentar.' });
    }
    const row: any = data?.[0];
    if (!row) return setPhase({ k: 'family', uid, email });
    const fam = Array.isArray(row.families) ? row.families[0] : row.families;
    return start(uid, email, row.family_id, fam?.invite_code || '', fam?.created_by || '');
  };

  const start = async (uid: string, email: string, familyId: string, code: string, owner: string) => {
    localStorage.setItem('nn-family', JSON.stringify({ id: familyId, code, owner }));
    setPhase({ k: 'loading', text: 'Conectando con los datos de la familia…' });
    const b = await supabaseBackend(sb!, familyId, uid, owner);
    setPhase({
      k: 'ready',
      backend: { db: b.db, user: b.user, mock: false },
      session: { mode: 'supabase', uid, email, familyId, inviteCode: code, ownerId: owner, signOut },
      close: b.close,
    });
  };

  useEffect(() => {
    if (!sb) {
      const b = localBackend();
      b.user.id().then((uid) =>
        setPhase({
          k: 'ready',
          backend: { ...b, mock: true },
          session: { mode: 'local', uid: uid!, email: '', familyId: 'local', inviteCode: 'PRUEBA', ownerId: 'u_dev_ines', signOut: async () => {} },
        }),
      );
      return;
    }
    let started = false;
    const { data: sub } = sb.auth.onAuthStateChange((ev, session) => {
      if (ev === 'SIGNED_OUT') setPhase({ k: 'login' });
      if (ev === 'PASSWORD_RECOVERY' && session) {
        started = true;
        setPhase({ k: 'recovery', uid: session.user.id, email: session.user.email || '' });
        return;
      }
      if (session && !started && (ev === 'INITIAL_SESSION' || ev === 'SIGNED_IN')) {
        started = true;
        void connect(session.user.id, session.user.email || '');
      } else if (!session && ev === 'INITIAL_SESSION') setPhase({ k: 'login' });
    });
    return () => sub.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => () => (phase.k === 'ready' ? phase.close?.() : undefined), [phase]);

  if (phase.k === 'ready')
    return (
      <SessionCtx.Provider value={phase.session}>
        {render(phase.backend)}
      </SessionCtx.Provider>
    );
  if (phase.k === 'login') return <Login />;
  if (phase.k === 'recovery') return <NewPassword onDone={() => connect(phase.uid, phase.email)} />;
  if (phase.k === 'family') return <FamilyChoice uid={phase.uid} email={phase.email} onDone={(id, code, owner) => start(phase.uid, phase.email, id, code, owner)} />;
  if (phase.k === 'error')
    return (
      <Frame>
        <p className="text-muted">{phase.text}</p>
        <button className="btn btn-primary mt-5" onClick={() => location.reload()}>
          Reintentar
        </button>
      </Frame>
    );
  return (
    <Frame>
      <p className="text-muted">{phase.text || 'Abriendo…'}</p>
    </Frame>
  );
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="safe-top grid min-h-screen place-items-center px-6 text-center">
      <div className="w-full max-w-sm">
        <Moon size={64} />
        <h1 className="mt-5 font-serif text-4xl text-forest">Nuestras noches</h1>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

const SITE = () => location.origin + location.pathname;

function Login() {
  const [mode, setMode] = useState<'in' | 'up' | 'forgot' | 'sent-up' | 'sent-forgot'>('in');
  const [email, setEmail] = useState(() => localStorage.getItem('nn-email') || '');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const c = new URLSearchParams(location.search).get(INVITE_PARAM);
    if (c) {
      localStorage.setItem('nn-invite', c.toUpperCase());
      setMode('up');
    }
  }, []);
  const okEmail = () => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
  const run = async (f: () => Promise<string | null>) => {
    setErr(null);
    if (!okEmail()) return setErr('Revisá el correo.');
    setBusy(true);
    try {
      const e = await f();
      if (e) setErr(e);
      else localStorage.setItem('nn-email', email.trim().toLowerCase());
    } finally {
      setBusy(false);
    }
  };
  const mail = () => email.trim().toLowerCase();
  const signIn = () =>
    run(async () => {
      const { error } = await sb!.auth.signInWithPassword({ email: mail(), password: pass });
      if (!error) return null;
      if (/confirm/i.test(error.message)) return 'Todavía no confirmaste el correo: buscá el mail de Supabase y tocá el enlace.';
      return 'Correo o contraseña incorrectos.';
    });
  const signUp = () =>
    run(async () => {
      if (pass.length < 8) return 'La contraseña tiene que tener al menos 8 caracteres.';
      const { data, error } = await sb!.auth.signUp({ email: mail(), password: pass, options: { emailRedirectTo: SITE() } });
      if (error) return /registered|exists/i.test(error.message) ? 'Ese correo ya tiene cuenta: entrá con tu contraseña.' : rateMsg(error.message);
      if (!data.session) setMode('sent-up');
      return null;
    });
  const forgot = () =>
    run(async () => {
      const { error } = await sb!.auth.resetPasswordForEmail(mail(), { redirectTo: SITE() });
      if (error) return rateMsg(error.message);
      setMode('sent-forgot');
      return null;
    });

  if (mode === 'sent-up' || mode === 'sent-forgot')
    return (
      <Frame>
        <p className="text-muted">
          {mode === 'sent-up' ? (
            <>
              Te mandamos un correo a <strong>{mail()}</strong> para confirmar la cuenta. Tocá el enlace (puede tardar un minuto; mirá también en correo no deseado) y después volvé acá y entrá con tu contraseña.
            </>
          ) : (
            <>
              Te mandamos un correo a <strong>{mail()}</strong> con un enlace para elegir una contraseña nueva.
            </>
          )}
        </p>
        <button className="btn btn-primary mt-5 w-full" onClick={() => setMode('in')}>
          Ya está, quiero entrar
        </button>
      </Frame>
    );

  return (
    <Frame>
      <p className="text-muted">{mode === 'up' ? 'Creá tu cuenta con tu correo y una contraseña.' : mode === 'forgot' ? 'Te mandamos un enlace para elegir una contraseña nueva.' : 'Entrá con tu correo y tu contraseña.'}</p>
      <label className="mt-5 block text-left">
        <span className="eyebrow">Correo</span>
        <input className="field mt-1" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      {mode !== 'forgot' && (
        <label className="mt-3 block text-left">
          <span className="eyebrow">Contraseña{mode === 'up' ? ' (mínimo 8 caracteres)' : ''}</span>
          <input
            className="field mt-1"
            type="password"
            autoComplete={mode === 'up' ? 'new-password' : 'current-password'}
            value={pass}
            onChange={(e) => setPass(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (mode === 'up' ? signUp() : signIn())}
          />
        </label>
      )}
      <button className="btn btn-primary mt-4 w-full" disabled={busy} onClick={mode === 'up' ? signUp : mode === 'forgot' ? forgot : signIn}>
        {busy ? 'Un momento…' : mode === 'up' ? 'Crear cuenta' : mode === 'forgot' ? 'Mandarme el enlace' : 'Entrar'}
      </button>
      {err && (
        <p className="mt-4 flex gap-2 rounded-2xl bg-terra-soft p-3 text-left text-sm text-terra-ink" role="alert">
          <Icon name="alert" size={18} /> {err}
        </p>
      )}
      <div className="mt-4 space-y-1">
        {mode !== 'in' && (
          <button className="btn btn-ghost w-full" onClick={() => setMode('in')}>
            Ya tengo cuenta: entrar
          </button>
        )}
        {mode !== 'up' && (
          <button className="btn btn-ghost w-full" onClick={() => setMode('up')}>
            Es la primera vez: crear cuenta
          </button>
        )}
        {mode === 'in' && (
          <button className="btn btn-ghost w-full text-sm" onClick={() => setMode('forgot')}>
            Me olvidé la contraseña
          </button>
        )}
      </div>
      <p className="mt-6 text-xs text-muted">Los datos del bebé solo los ven las personas que entran al espacio de la familia con su cuenta.</p>
    </Frame>
  );
}

const rateMsg = (m: string) => (/rate|seconds|limit/i.test(m) ? 'Se mandaron varios correos seguidos. Esperá unos minutos y probá de nuevo.' : 'No se pudo: ' + m);

function NewPassword({ onDone }: { onDone: () => void }) {
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    if (pass.length < 8) return setErr('Tiene que tener al menos 8 caracteres.');
    setBusy(true);
    const { error } = await sb!.auth.updateUser({ password: pass });
    setBusy(false);
    if (error) return setErr('No se pudo guardar: ' + error.message);
    onDone();
  };
  return (
    <Frame>
      <p className="text-muted">Elegí tu contraseña nueva.</p>
      <input className="field mt-5" type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
      <button className="btn btn-primary mt-4 w-full" disabled={busy} onClick={save}>
        Guardar y entrar
      </button>
      {err && <p className="mt-4 rounded-2xl bg-terra-soft p-3 text-sm text-terra-ink">{err}</p>}
    </Frame>
  );
}

function FamilyChoice({ email, onDone }: { uid: string; email: string; onDone: (id: string, code: string, owner: string) => void }) {
  const preset = new URLSearchParams(location.search).get(INVITE_PARAM) || localStorage.getItem('nn-invite') || '';
  const [mode, setMode] = useState<'pick' | 'join'>(preset ? 'join' : 'pick');
  const [code, setCode] = useState(preset.toUpperCase());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const after = async (id: string) => {
    const { data } = await sb!.from('families').select('created_by, invite_code').eq('id', id).single();
    history.replaceState(null, '', location.pathname + location.hash);
    localStorage.removeItem('nn-invite');
    onDone(id, data?.invite_code || '', data?.created_by || '');
  };
  const create = async () => {
    setBusy(true);
    setErr(null);
    const { data, error } = await sb!.rpc('create_family');
    setBusy(false);
    if (error) return setErr('No se pudo crear el espacio: ' + error.message);
    await after(data as string);
  };
  const join = async () => {
    setBusy(true);
    setErr(null);
    const { data, error } = await sb!.rpc('join_family', { p_code: code.trim().toUpperCase() });
    setBusy(false);
    if (error || !data) return setErr('Ese código no existe. Revisalo con quien te invitó.');
    await after(data as string);
  };

  return (
    <Frame>
      <p className="text-sm text-muted">Entraste como {email}.</p>
      {mode === 'pick' ? (
        <div className="mt-5 space-y-3">
          <button className="btn btn-primary w-full" disabled={busy} onClick={create}>
            Crear el espacio de nuestra familia
          </button>
          <button className="btn btn-soft w-full" onClick={() => setMode('join')}>
            Tengo un código de invitación
          </button>
          <p className="pt-2 text-xs text-muted">Si otra persona ya creó el espacio, pedile el código: lo encuentra en Ajustes → Quiénes usan la app.</p>
        </div>
      ) : (
        <div className="mt-5">
          <label className="block text-left">
            <span className="eyebrow">Código de invitación</span>
            <input className="field mt-1 text-center text-2xl uppercase tracking-[0.25em]" value={code} maxLength={12} onChange={(e) => setCode(e.target.value.toUpperCase())} />
          </label>
          <button className="btn btn-primary mt-4 w-full" disabled={busy || code.trim().length < 6} onClick={join}>
            Unirme
          </button>
          <button className="btn btn-ghost mt-2 w-full" onClick={() => setMode('pick')}>
            Volver
          </button>
        </div>
      )}
      {err && (
        <p className="mt-4 flex gap-2 rounded-2xl bg-terra-soft p-3 text-left text-sm text-terra-ink" role="alert">
          <Icon name="alert" size={18} /> {err}
        </p>
      )}
    </Frame>
  );
}
