// Recorrido de bienvenida: muestra, paso a paso, todo lo que se puede hacer.
// Aparece la primera vez que cada persona entra y se puede volver a ver desde
// Ajustes o desde "Más".
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../lib/store';

export const openTour = () => window.dispatchEvent(new Event('nn-tour'));

type Slide = { emoji: string; title: string; lines: string[]; where?: string };

function slides(baby: string): Slide[] {
  return [
    {
      emoji: '🌙',
      title: 'Bienvenidos a Nuestras noches',
      lines: [`Una app para acompañar el sueño de ${baby} en familia, de a poco y sin apuros.`, 'Te muestro en un minuto todo lo que podés hacer.'],
    },
    {
      emoji: '➕',
      title: 'Registrar con un toque',
      lines: ['Siesta, noche, despertares, tomas, llanto y comidas.', '¿Te olvidaste de anotar algo? Con "Registro anterior" lo cargás después, con la hora que fue.'],
      where: 'El botón redondo del medio, abajo',
    },
    {
      emoji: '🏠',
      title: 'Hoy',
      lines: ['"Qué hacer ahora" junta lo pendiente: remedios, comida, la rutina, el repaso.', 'Ves cuánto lleva durmiendo o despierta y el resumen del día.'],
      where: 'Abajo a la izquierda',
    },
    {
      emoji: '🌜',
      title: 'De noche',
      lines: ['Cuando registrás que se durmió, te pregunto cómo fue, todo con botones (o lo saltás).', 'El Asistente nocturno te guía cuando se despierta.', 'De noche la app se pone oscura para no encandilar.'],
      where: 'Asistente: la luna de arriba en Hoy',
    },
    {
      emoji: '🗓️',
      title: 'Mi plan',
      lines: ['El programa de 21 días, día por día, con lo que puede hacer cada uno.', 'Las rutinas de la noche y de la siesta, para seguir paso a paso.'],
      where: 'Debajo del botón del medio',
    },
    {
      emoji: '📈',
      title: 'Evolución y repaso semanal',
      lines: ['Gráficos de los últimos 7 días hasta todo el historial.', 'Cada semana el repaso te propone opciones: a su ritmo o un desafío. Elegís vos.'],
      where: 'Evolución, abajo · Repaso, en "Más"',
    },
    {
      emoji: '🥄',
      title: 'Comidas',
      lines: ['Qué probar cada día: con lo que tenés en casa o como desafío.', 'Anotá qué comió, a qué hora y si fue desayuno, almuerzo, merienda, cena o colación.', 'Recetas y lista de compras.'],
      where: 'En "Más"',
    },
    {
      emoji: '💊',
      title: 'Salud',
      lines: ['Vitaminas y remedios: te aviso a la hora y vuelvo a avisar hasta que lo marcás.', 'Consultas con recordatorio, y peso y talla.'],
      where: 'En "Más"',
    },
    {
      emoji: '👨‍👩‍👧',
      title: 'En familia',
      lines: ['Invitá a quienes la cuidan: pareja, niñera o abuelos. Todos ven lo mismo al instante.', 'Activá las notificaciones para recibir los avisos con la app cerrada.'],
      where: 'Ajustes: el engranaje de arriba en Hoy',
    },
    {
      emoji: '✨',
      title: '¡Listo!',
      lines: ['Si en algún momento querés repasar esto, está en Ajustes → "Cómo usar la app".', 'Vamos de a poco. Cada noche cuenta.'],
    },
  ];
}

export function Tour() {
  const s = useStore();
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const touch = useRef<number | null>(null);
  const baby = s.family?.babyName && s.family.babyName !== 'el bebé' ? s.family.babyName : 'tu bebé';
  const list = slides(baby);

  // primera vez: cuando ya se sabe que esta persona no lo vio
  useEffect(() => {
    if (!s.prefsLoaded || !s.familyLoaded || s.prefs.tourSeen) return;
    const t = setTimeout(() => {
      setI(0);
      setOpen(true);
    }, 600);
    return () => clearTimeout(t);
  }, [s.prefsLoaded, s.familyLoaded, s.prefs.tourSeen]);

  useEffect(() => {
    const f = () => {
      setI(0);
      setOpen(true);
    };
    window.addEventListener('nn-tour', f);
    return () => window.removeEventListener('nn-tour', f);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;
  const close = () => {
    setOpen(false);
    if (!s.prefs.tourSeen) void s.setPrefs({ tourSeen: Date.now() });
  };
  const last = i === list.length - 1;
  const sl = list[i];
  const next = () => (last ? close() : setI(i + 1));
  const back = () => setI(Math.max(0, i - 1));

  return (
    <div
      className="safe-top safe-bottom fixed inset-0 z-[60] flex flex-col bg-bg px-6"
      role="dialog"
      aria-modal="true"
      aria-label="Cómo usar la app"
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current === null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        touch.current = null;
        if (dx < -50) next();
        else if (dx > 50) back();
      }}
    >
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted">
          {i + 1} de {list.length}
        </span>
        {!last && (
          <button className="min-h-11 px-2 text-sm font-medium text-muted underline" onClick={close}>
            Saltar
          </button>
        )}
      </div>

      <div key={i} className="fade-in mx-auto flex w-full max-w-md flex-1 flex-col justify-center">
        <p className="text-center text-[72px] leading-none">{sl.emoji}</p>
        <h2 className="mt-6 text-center font-serif text-[34px] leading-tight text-forest">{sl.title}</h2>
        <div className="mt-5 space-y-3">
          {sl.lines.map((x, k) => (
            <p key={k} className="text-center text-[17px] leading-snug">
              {x}
            </p>
          ))}
        </div>
        {sl.where && (
          <p className="mx-auto mt-6 rounded-full bg-sand px-4 py-2 text-center text-sm">
            📍 {sl.where}
          </p>
        )}
      </div>

      <div className="mx-auto w-full max-w-md pb-4">
        <div className="mb-5 flex justify-center gap-1.5" aria-hidden="true">
          {list.map((_, k) => (
            <span key={k} className={`h-2 rounded-full transition-all ${k === i ? 'w-6 bg-forest' : 'w-2 bg-line'}`} />
          ))}
        </div>
        <div className="flex gap-2">
          {i > 0 && (
            <button className="btn btn-ghost" onClick={back}>
              Atrás
            </button>
          )}
          <button className="btn btn-primary flex-1" onClick={next}>
            {i === 0 ? 'Empezar el recorrido' : last ? 'Empezar a usarla' : 'Siguiente'}
          </button>
        </div>
      </div>
    </div>
  );
}
