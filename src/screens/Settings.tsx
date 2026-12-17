import { openTour } from '../components/Tour';
import { useEffect, useState } from 'react';
import { useStore } from '../lib/store';
import type { Family, Prefs } from '../lib/model';
import { KIND_LABEL, ROLE_LABEL, asText } from '../lib/model';
import { ageOf, hhmm, shortDate, todayKey, toLocalInput } from '../lib/time';
import { Confirm, Icon, Section, toast } from '../components/ui';
import { useSession } from '../lib/supabase';
import { pushState, enablePush, disablePush, testPush, isStandalone, type PushState } from '../lib/push';
import { go } from '../App';

export function Settings() {
  const s = useStore();
  const fam = s.family!;
  const [f, setF] = useState<Family>(fam);
  const [nick, setNick] = useState(s.me ? fam.members[s.me]?.nickname || '' : '');
  const [wipe, setWipe] = useState(false);
  const [exported, setExported] = useState<string | null>(null);
  useEffect(() => setF(fam), [fam]);
  const dirty = JSON.stringify(f) !== JSON.stringify(fam);
  const set = <K extends keyof Family>(k: K, v: Family[K]) => setF((x) => ({ ...x, [k]: v }));
  const setB = (k: keyof Family['baseline'], v: any) => setF((x) => ({ ...x, baseline: { ...x.baseline, [k]: v } }));
  const P = s.prefs;
  const setP = (p: Partial<Prefs>) => s.setPrefs(p);

  const doExport = async (kind: 'json' | 'csv') => {
    const data = await s.exportAll();
    if (!data) return;
    let text: string;
    let filename: string;
    if (kind === 'json') {
      text = JSON.stringify(data, null, 2);
      filename = `nuestras-noches-${todayKey()}.json`;
    } else {
      const rows = [['tipo', 'inicio', 'fin', 'duracion_min', 'acompanio', 'conciliacion', 'estado', 'lado', 'notas', 'eliminado']];
      for (const e of data.events) {
        rows.push([
          KIND_LABEL[e.kind as keyof typeof KIND_LABEL],
          toLocalInput(e.start).replace('T', ' '),
          e.end ? toLocalInput(e.end).replace('T', ' ') : '',
          e.end ? String(Math.round((e.end - e.start) / 60000)) : '',
          s.name(e.caregiver || e.by),
          asText(e.settle),
          asText(e.mood, ', '),
          e.side || '',
          (e.notes || '').replace(/\s+/g, ' '),
          e.deleted ? 'sí' : '',
        ]);
      }
      text = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
      filename = `nuestras-noches-${todayKey()}.csv`;
    }
    try {
      const file = new File([text], filename, { type: kind === 'csv' ? 'text/csv' : 'application/json' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: filename });
        return;
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast('Archivo listo');
    } catch (e: any) {
      if (e?.name !== 'AbortError') setExported(text);
    }
  };

  return (
    <div>
      <div className="flex items-center pt-3">
        <button className="-ml-2 flex min-h-11 items-center gap-1 pr-3 text-forest" onClick={() => go('hoy')}>
          <Icon name="left" size={20} /> Hoy
        </button>
      </div>
      <h1 className="mt-2 font-serif text-[38px] leading-none text-forest">Familia y ajustes</h1>

      <button className="card mt-5 flex w-full items-center gap-3 p-4 text-left" onClick={openTour}>
        <span className="text-3xl">✨</span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Cómo usar la app</span>
          <span className="block text-sm text-muted">Un recorrido corto por todo lo que podés hacer.</span>
        </span>
        <Icon name="right" size={18} className="text-muted" />
      </button>

      <Section title="Quiénes usan la app">
        <div className="card px-4">
          {Object.entries(fam.members).map(([id, m]) => (
            <div key={id} className="flex items-center justify-between border-b border-line py-3 last:border-0">
              <span>
                <span className="font-medium">{m.nickname}</span>
                <span className="block text-xs text-muted">
                  {ROLE_LABEL[m.role] || 'Cuidador/a'} · se sumó el {shortDate(m.joinedAt)}
                </span>
              </span>
              {id === s.me && <span className="text-xs text-forest">Vos</span>}
            </div>
          ))}
        </div>
        {s.me && (
          <div className="mt-3 flex gap-2">
            <input className="field flex-1" value={nick} onChange={(e) => setNick(e.target.value)} aria-label="Tu nombre en la app" />
            <button
              className="btn btn-soft"
              disabled={!nick.trim() || nick === fam.members[s.me]?.nickname}
              onClick={async () => {
                await s.patchFamily({ members: { [s.me!]: { ...fam.members[s.me!], nickname: nick.trim().slice(0, 30) } } } as any);
                toast('Nombre actualizado');
              }}
            >
              Cambiar
            </button>
          </div>
        )}
        <Invite open={Object.keys(fam.members).length < 2} />
      </Section>

      <Section title="El bebé">
        <div className="card space-y-3 p-4">
          <label className="block">
            <span className="eyebrow">Nombre</span>
            <input className="field mt-1" value={f.babyName} onChange={(e) => set('babyName', e.target.value)} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label>
              <span className="eyebrow">Nacimiento</span>
              <input type="date" className="field mt-1" value={f.birth} onChange={(e) => set('birth', e.target.value)} />
            </label>
            <label>
              <span className="eyebrow">Peso (kg)</span>
              <input inputMode="decimal" className="field mt-1" value={f.weightKg ?? ''} onChange={(e) => set('weightKg', e.target.value ? Number(e.target.value.replace(',', '.')) : undefined)} />
            </label>
          </div>
          <p className="text-sm text-muted">Edad hoy: {ageOf(f.birth).text}</p>
          <label className="block">
            <span className="eyebrow">Alimentación</span>
            <input className="field mt-1" value={f.feeding} onChange={(e) => set('feeding', e.target.value)} />
          </label>
          <label className="block">
            <span className="eyebrow">Dónde duerme</span>
            <input className="field mt-1" value={f.sleepPlace} onChange={(e) => set('sleepPlace', e.target.value)} />
          </label>
          <label className="block">
            <span className="eyebrow">Cómo concilia hoy</span>
            <input className="field mt-1" value={f.settling} onChange={(e) => set('settling', e.target.value)} />
          </label>
        </div>
      </Section>

      <Section title="Rutina de referencia">
        <div className="card space-y-3 p-4">
          <p className="text-sm text-muted">Es el punto de partida que nos contaron, no un horario obligatorio.</p>
          <div className="grid grid-cols-2 gap-3">
            <label>
              <span className="eyebrow">Se despierta</span>
              <input type="time" className="field mt-1" value={f.baseline.wake} onChange={(e) => setB('wake', e.target.value)} />
            </label>
            <label>
              <span className="eyebrow">Duración de siestas</span>
              <input className="field mt-1" value={f.baseline.napLength} onChange={(e) => setB('napLength', e.target.value)} />
            </label>
          </div>
          <label className="block">
            <span className="eyebrow">Siestas (horarios separados por coma)</span>
            <input className="field mt-1" value={f.baseline.naps.join(', ')} onChange={(e) => setB('naps', e.target.value.split(',').map((x) => x.trim()).filter(Boolean))} />
          </label>
          <label className="block">
            <span className="eyebrow">Hora de dormir</span>
            <input className="field mt-1" value={f.baseline.bedtime} onChange={(e) => setB('bedtime', e.target.value)} />
          </label>
          <label className="block">
            <span className="eyebrow">Despertares habituales</span>
            <textarea className="field mt-1 min-h-[70px]" value={f.baseline.wakings} onChange={(e) => setB('wakings', e.target.value)} />
          </label>
        </div>
      </Section>
      {dirty && (
        <div className="sticky bottom-24 z-20 mt-4">
          <button
            className="btn btn-primary w-full shadow-lg"
            onClick={async () => {
              if (!/^\d{4}-\d{2}-\d{2}$/.test(f.birth)) return toast('Revisá la fecha de nacimiento');
              const { members: _m, ...rest } = f;
              void _m;
              await s.patchFamily(rest);
              toast('Perfil actualizado');
            }}
          >
            Guardar cambios
          </button>
        </div>
      )}

      <Section title="Modo nocturno">
        <div className="card p-4">
          <div className="flex gap-2">
            {(
              [
                ['auto', 'Automático'],
                ['on', 'Siempre'],
                ['off', 'Nunca'],
              ] as const
            ).map(([k, l]) => (
              <button key={k} className="chip flex-1 justify-center" aria-pressed={P.nightMode === k} onClick={() => setP({ nightMode: k })}>
                {l}
              </button>
            ))}
          </div>
          {P.nightMode === 'auto' && (
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label>
                <span className="eyebrow">Desde</span>
                <input type="time" className="field mt-1" value={P.nightFrom} onChange={(e) => setP({ nightFrom: e.target.value })} />
              </label>
              <label>
                <span className="eyebrow">Hasta</span>
                <input type="time" className="field mt-1" value={P.nightTo} onChange={(e) => setP({ nightTo: e.target.value })} />
              </label>
            </div>
          )}
          <p className="mt-3 text-xs text-muted">Fondo oscuro cálido, sin animaciones ni sonidos. Es una preferencia de cada persona.</p>
        </div>
      </Section>

      <Section title="Notificaciones">
        <PushCard />
        <div className="card mt-3 p-4 text-sm">
          <p className="font-semibold">Qué querés que te avise</p>
          <div className="mt-2 space-y-1">
            {(
              [
                ['abierto', 'Registro abierto hace mucho (¿sigue durmiendo?)'],
                ['cansancio', 'Lleva un rato despierto: observar señales de sueño (orientativo)'],
                ['rutina', 'Se acerca la hora de la rutina nocturna'],
                ['relevo', 'Cambio de turno y relevos que te pasan'],
                ['programa', 'Actividad del programa pendiente'],
                ['pareja', 'Cuando otra persona registra un despertar'],
                ['salud', 'Vitaminas y remedios a su hora, y consultas médicas'],
                ['comidas', 'Comidas: qué toca probar hoy y si ya comió'],
              ] as const
            ).map(([k, l]) => (
              <label key={k} className="flex min-h-11 items-center justify-between gap-3">
                <span>{l}</span>
                <input type="checkbox" className="h-5 w-5 accent-[var(--forest)]" checked={!!P.notify[k]} onChange={(e) => setP({ notify: { ...P.notify, [k]: e.target.checked } })} />
              </label>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label>
              <span className="eyebrow">Silencio desde</span>
              <input type="time" className="field mt-1" value={P.quietFrom} onChange={(e) => setP({ quietFrom: e.target.value })} />
            </label>
            <label>
              <span className="eyebrow">Hasta</span>
              <input type="time" className="field mt-1" value={P.quietTo} onChange={(e) => setP({ quietTo: e.target.value })} />
            </label>
          </div>
          <p className="mt-2 text-xs text-muted">En el horario de silencio solo llegan los relevos que te pasan y el aviso de registro abierto. Estos avisos también se muestran dentro de la app.</p>
        </div>
      </Section>

      <Section title="Instalarla en el celular">
        <div className="card space-y-3 p-4 text-sm">
          {isStandalone() ? (
            <p>Ya la estás usando instalada. 🌙</p>
          ) : (
            <>
              <p>
                <strong>iPhone:</strong> abrí esta página en <em>Safari</em>, tocá <em>Compartir</em> (el cuadrado con la flecha) → <em>Agregar a Inicio</em> (o <em>Agregar a pantalla de inicio</em>) → <em>Agregar</em>. Después abrila desde el ícono: así funcionan las notificaciones.
              </p>
              <p>
                <strong>Android:</strong> en Chrome, menú ⋮ → <em>Instalar aplicación</em> (o <em>Agregar a pantalla principal</em>).
              </p>
            </>
          )}
          <p className="text-xs text-muted">Sin conexión podés ver lo último que se cargó y seguir registrando: queda en cola y se envía al volver.</p>
        </div>
      </Section>

      <Section title="Tus datos">
        <div className="card space-y-3 p-4 text-sm">
          <p>Exportá todo como respaldo o para llevar al pediatra.</p>
          <div className="flex gap-2">
            <button className="btn btn-soft flex-1" onClick={() => doExport('csv')}>
              <Icon name="download" size={18} /> Planilla (CSV)
            </button>
            <button className="btn btn-soft flex-1" onClick={() => doExport('json')}>
              <Icon name="download" size={18} /> Respaldo completo
            </button>
          </div>
          <label className="btn btn-ghost w-full cursor-pointer">
            <Icon name="up" size={18} /> Importar un respaldo (.json)
            <input
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                try {
                  const n = await s.importAll(JSON.parse(await file.text()));
                  toast(`Listo: se importaron ${n} registros`);
                } catch (x: any) {
                  toast(x?.message || 'No se pudo leer el archivo');
                }
              }}
            />
          </label>
          <p className="text-xs text-muted">Sirve para pasar lo que cargaron en la versión anterior. Si un registro ya existe, se actualiza (no se duplica).</p>
          {exported && (
            <div>
              <p className="text-xs text-muted">No se pudo descargar el archivo. Copiá el contenido:</p>
              <textarea readOnly className="field mt-1 h-32 font-mono text-xs" value={exported} />
              <button
                className="btn btn-ghost mt-2"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(exported);
                    toast('Copiado');
                  } catch {
                    toast('Seleccioná el texto y copialo manualmente');
                  }
                }}
              >
                <Icon name="copy" size={18} /> Copiar
              </button>
            </div>
          )}
          {s.isOwner && (
            <>
              <hr className="border-line" />
              <p>Eliminar todos los datos de la familia (registros, programa, rutinas, tareas y notas). Las preferencias personales de cada persona se borran desde su propia cuenta.</p>
              <button className="btn border border-danger/40 text-danger" onClick={() => setWipe(true)}>
                <Icon name="trash" size={18} /> Eliminar todos los datos
              </button>
            </>
          )}
        </div>
      </Section>

      <Account />

      <p className="mt-8 text-center text-xs text-muted">
        Nuestras noches es una herramienta educativa y de organización familiar. No es un dispositivo médico y no reemplaza al pediatra.
        <br />
        Hora de Uruguay · {hhmm(Date.now())}
      </p>

      <Confirm
        open={wipe}
        onClose={() => setWipe(false)}
        title="¿Eliminar todos los datos?"
        text="Se borran para siempre todos los registros, el avance del programa, las rutinas, tareas y notas de la familia. No se puede deshacer. Te recomendamos exportar un respaldo antes."
        ok="Eliminar todo"
        danger
        onOk={async () => {
          const n = await s.wipeAll();
          toast(`Se eliminaron ${n} documentos`);
        }}
      />
    </div>
  );
}

function Invite({ open }: { open: boolean }) {
  const ses = useSession();
  const code = ses?.inviteCode || '';
  const link = `${location.origin}${location.pathname}?codigo=${code}`;
  return (
    <details className="card mt-3 p-4 text-sm" open={open}>
      <summary className="min-h-11 cursor-pointer py-2 font-semibold">Invitar a otra persona (papá, niñera…)</summary>
      <p className="mt-1">Código de invitación de la familia:</p>
      <p className="mt-1 select-all text-center font-mono text-2xl tracking-[0.25em] text-forest">{code}</p>
      <ol className="mt-3 list-decimal space-y-1.5 pl-5">
        <li>Mandale este enlace (por WhatsApp, por ejemplo).</li>
        <li>Crea su cuenta con su correo y una contraseña, y confirma el mail que le llega.</li>
        <li>El código de invitación ya viene cargado: toca <strong>Unirme</strong> y queda en este mismo espacio.</li>
      </ol>
      <button
        className="btn btn-soft mt-3 w-full"
        onClick={async () => {
          const text = `Te invito a Nuestras noches: ${link}`;
          try {
            if (navigator.share) await navigator.share({ text });
            else {
              await navigator.clipboard.writeText(text);
              toast('Enlace copiado');
            }
          } catch {
            /* cancelado */
          }
        }}
      >
        <Icon name="copy" size={18} /> Compartir enlace de invitación
      </button>
      <p className="mt-2 text-xs text-muted">Al entrar, cada persona elige su rol (mamá, papá, niñera…). Cualquiera con este código puede entrar al espacio: compartilo solo con quien cuida al bebé.</p>
    </details>
  );
}

const PUSH_TEXT: Record<PushState, string> = {
  'no-config': 'Las notificaciones todavía no están configuradas en el servidor.',
  unsupported: 'Este navegador no permite notificaciones push. Probá con Safari (iPhone) o Chrome (Android).',
  'need-install': 'En iPhone las notificaciones funcionan solo con la app instalada: agregala a la pantalla de inicio (ver abajo) y activalas desde ahí.',
  denied: 'Las notificaciones están bloqueadas. Activalas en Ajustes del celular → Notificaciones → Nuestras noches.',
  off: 'Las notificaciones están apagadas en este dispositivo.',
  on: 'Las notificaciones están activas en este dispositivo.',
};

function PushCard() {
  const ses = useSession();
  const [st, setSt] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    pushState().then(setSt).catch(() => setSt('unsupported'));
  }, []);
  if (!st) return null;
  return (
    <div className="card p-4 text-sm">
      <p className="flex items-start gap-2">
        <Icon name={st === 'on' ? 'check' : 'alert'} size={18} className="mt-0.5 shrink-0" /> {PUSH_TEXT[st]}
      </p>
      {st === 'off' && ses && (
        <button
          className="btn btn-primary mt-3 w-full"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              setSt(await enablePush(ses.familyId));
            } catch (e: any) {
              toast(e?.message || 'No se pudo activar');
            } finally {
              setBusy(false);
            }
          }}
        >
          Activar notificaciones en este celular
        </button>
      )}
      {st === 'on' && (
        <div className="mt-3 flex gap-2">
          <button
            className="btn btn-soft flex-1"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const n = await testPush();
                toast(n ? 'Prueba enviada: debería llegar en unos segundos' : 'El servidor no encontró este dispositivo. Desactivá y volvé a activar.');
              } catch (e: any) {
                toast(e?.message || 'No se pudo enviar la prueba');
              } finally {
                setBusy(false);
              }
            }}
          >
            Enviar una prueba
          </button>
          <button
            className="btn btn-ghost"
            onClick={async () => {
              await disablePush();
              setSt('off');
            }}
          >
            Desactivar
          </button>
        </div>
      )}
      <p className="mt-2 text-xs text-muted">Se activa por separado en cada celular. Cada persona elige qué avisos recibe.</p>
    </div>
  );
}

function Account() {
  const ses = useSession();
  const [out, setOut] = useState(false);
  if (!ses || ses.mode !== 'supabase') return null;
  return (
    <Section title="Tu cuenta">
      <div className="card flex items-center justify-between gap-3 p-4 text-sm">
        <span className="min-w-0 truncate">{ses.email}</span>
        <button className="btn btn-ghost" onClick={() => setOut(true)}>
          Cerrar sesión
        </button>
      </div>
      <Confirm open={out} onClose={() => setOut(false)} title="¿Cerrar sesión en este dispositivo?" text="Los datos quedan guardados. Para volver a entrar usás tu correo y tu contraseña." ok="Cerrar sesión" onOk={() => ses.signOut()} />
    </Section>
  );
}
