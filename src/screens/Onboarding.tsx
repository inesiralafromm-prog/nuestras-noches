import { useState } from 'react';
import { useStore } from '../lib/store';
import { newId } from '../lib/backend';
import type { Family, Member, Routine } from '../lib/model';
import { Moon } from '../App';
import { Icon, toast } from '../components/ui';

const DEFAULT_ROUTINES = (): Routine[] => [
  {
    id: newId(),
    name: 'Rutina de la noche',
    kind: 'noche',
    order: 0,
    updatedAt: Date.now(),
    steps: [
      'Reducir estímulos y bajar el ritmo de la casa',
      'Bajar la intensidad de la luz',
      'Baño tibio o lavado tranquilo (opcional)',
      'Cambiar el pañal',
      'Ropa de dormir adecuada a la temperatura',
      'Ofrecer pecho según necesidad',
      'Cantar la canción de siempre',
      'Acompañar la conciliación en la cuna',
    ].map((text) => ({ id: newId(), text })),
  },
  {
    id: newId(),
    name: 'Rutina corta de siesta',
    kind: 'siesta',
    order: 1,
    updatedAt: Date.now(),
    steps: ['Cuarto en penumbra', 'Cambiar el pañal', 'Frase o canción corta de siesta', 'Acompañar hasta que se duerma'].map((text) => ({ id: newId(), text })),
  },
];

export function Onboarding() {
  const s = useStore();
  const creating = !s.family;
  const [nickname, setNickname] = useState('');
  const [role, setRole] = useState<Member['role']>(creating ? 'mama' : 'papa');
  const [babyName, setBabyName] = useState('');
  const [birth, setBirth] = useState('');
  const [weight, setWeight] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!s.me)
    return (
      <Wrap>
        <p className="text-muted">No pudimos identificar tu usuario de Claude. Iniciá sesión y volvé a abrir la app.</p>
      </Wrap>
    );

  if (s.readOnly)
    return (
      <Wrap>
        <p className="text-muted">
          Tu usuario no tiene permiso para escribir en este espacio. Pedile a quien lo creó el código de invitación.
        </p>
      </Wrap>
    );

  const submit = async () => {
    setErr(null);
    if (!nickname.trim()) return setErr('Escribí cómo querés que te llamemos.');
    if (creating) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(birth)) return setErr('Revisá la fecha de nacimiento.');
      const w = Number(weight.replace(',', '.'));
      if (weight && (!Number.isFinite(w) || w < 1 || w > 30)) return setErr('Revisá el peso (en kg).');
    }
    setBusy(true);
    try {
      const me = s.me as string;
      const member: Member = { nickname: nickname.trim().slice(0, 30), role, joinedAt: Date.now() };
      if (creating) {
        const fam: Family = {
          babyName: babyName.trim().slice(0, 40) || 'el bebé',
          birth,
          weightKg: weight ? Number(weight.replace(',', '.')) : undefined,
          feeding: '',
          sleepPlace: '',
          settling: '',
          baseline: { wake: '', naps: [], napLength: '', bedtime: '', wakings: '' },
          members: { [me]: member },
          createdAt: Date.now(),
          createdBy: me,
        };
        await s.setFamily(fam);
        for (const r of DEFAULT_ROUTINES()) await s.saveRoutine(r);
        await s.setProgram({ startDate: null, status: 'sin-empezar', currentDay: 1, log: [] });
        toast('Espacio familiar creado');
      } else {
        await s.patchFamily({ members: { [me]: member } } as any);
        toast(`Bienvenido/a, ${member.nickname}`);
      }
    } catch (e: any) {
      setErr(e?.message || 'No se pudo guardar.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Wrap>
      <p className="text-muted">
        {creating
          ? 'Creemos el espacio de la familia. Todo lo que registren queda guardado y se comparte solo con quienes tengan acceso a esta app.'
          : `Te sumás al espacio de ${s.family?.babyName}. Elegí cómo querés que te vean los demás en los registros.`}
      </p>
      <div className="mt-6 space-y-4 text-left">
        <label className="block">
          <span className="eyebrow">Tu nombre en la app</span>
          <input className="field mt-1" value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="Tu nombre" autoComplete="given-name" />
        </label>
        <div>
          <span className="eyebrow">Rol</span>
          <div className="mt-1 flex gap-2">
            {(
              [
                ['mama', 'Mamá'],
                ['papa', 'Papá'],
                ['ninera', 'Niñera'],
                ['otro', 'Otra'],
              ] as const
            ).map(([v, l]) => (
              <button key={v} className="chip flex-1 justify-center" aria-pressed={role === v} onClick={() => setRole(v)}>
                {l}
              </button>
            ))}
          </div>
        </div>
        {creating && (
          <>
            <label className="block">
              <span className="eyebrow">Nombre del bebé (opcional)</span>
              <input className="field mt-1" value={babyName} onChange={(e) => setBabyName(e.target.value)} placeholder="Como le dicen en casa" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="eyebrow">Fecha de nacimiento</span>
                <input type="date" className="field mt-1" value={birth} onChange={(e) => setBirth(e.target.value)} />
              </label>
              <label className="block">
                <span className="eyebrow">Peso de referencia (kg)</span>
                <input inputMode="decimal" className="field mt-1" value={weight} onChange={(e) => setWeight(e.target.value)} />
              </label>
            </div>
            <p className="rounded-2xl bg-sage-soft p-3 text-sm text-forest">
              Cargamos como punto de partida la rutina que nos contaron (despierta 09:00, siestas de 30–40 min, a dormir entre 20 y 21). Es editable en Ajustes y no es un horario obligatorio.
            </p>
          </>
        )}
        {err && (
          <p className="flex gap-2 rounded-2xl bg-terra-soft p-3 text-sm text-terra-ink" role="alert">
            <Icon name="alert" size={18} /> {err}
          </p>
        )}
        <button className="btn btn-primary w-full" disabled={busy} onClick={submit}>
          {busy ? 'Guardando…' : creating ? 'Crear espacio familiar' : 'Unirme'}
        </button>
      </div>
    </Wrap>
  );
}

function Wrap({ children }: { children: React.ReactNode }) {
  return (
    <div className="safe-top mx-auto max-w-md px-6 pb-16 pt-10 text-center">
      <Moon size={56} />
      <h1 className="mt-5 font-serif text-[40px] leading-none text-forest">Nuestras noches</h1>
      <p className="mt-2 mb-6 text-sm text-muted">Acompañar el sueño, de a poco y en equipo</p>
      {children}
    </div>
  );
}
