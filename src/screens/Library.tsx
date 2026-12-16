import { useEffect, useMemo, useState } from 'react';
import { ARTICLES, CATEGORIES, articleBySlug } from '../content/articles';
import type { Article, Evidence } from '../content/types';
import { useStore } from '../lib/store';
import { Empty, Icon } from '../components/ui';
import { go } from '../App';

export const EVIDENCE_LABEL: Record<Evidence, string> = {
  guia: 'Guía pediátrica oficial',
  evidencia: 'Respaldado por estudios',
  consenso: 'Consenso de expertos',
  opinion: 'Orientación del curso · evidencia limitada',
};

let pendingSlug: string | null = null;
export function openArticle(slug: string) {
  pendingSlug = slug;
  go('biblioteca');
}

const norm = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function Library() {
  const s = useStore();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const [only, setOnly] = useState<'todos' | 'favoritos' | 'pendientes'>('todos');
  const [open, setOpen] = useState<Article | null>(() => {
    const a = pendingSlug ? articleBySlug(pendingSlug) || null : null;
    pendingSlug = null;
    return a;
  });

  const list = useMemo(() => {
    const n = norm(q.trim());
    return ARTICLES.filter((a) => (!cat || a.category === cat) && (only !== 'favoritos' || s.prefs.favorites[a.slug]) && (only !== 'pendientes' || !s.prefs.read[a.slug]) && (!n || norm([a.title, a.summary, a.category, ...a.body, ...a.tips].join(' ')).includes(n)));
  }, [q, cat, only, s.prefs]);

  if (open) return <Reader a={open} onBack={() => setOpen(null)} />;
  const readCount = ARTICLES.filter((a) => s.prefs.read[a.slug]).length;

  return (
    <div>
      <header className="pt-4">
        <h1 className="font-serif text-[38px] leading-none text-forest">Biblioteca</h1>
        <p className="mt-2 text-sm text-muted">
          {readCount} de {ARTICLES.length} leídos. Cada artículo indica qué tan respaldado está y de dónde sale.
        </p>
      </header>
      <label className="relative mt-4 block">
        <Icon name="search" size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
        <input className="field pl-11" type="search" placeholder="Buscar: siestas, lactancia, despertares…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar en la biblioteca" />
      </label>
      <div className="scroll-x -mx-5 mt-3 flex gap-2 px-5">
        {(['todos', 'pendientes', 'favoritos'] as const).map((k) => (
          <button key={k} className="chip shrink-0" aria-pressed={only === k} onClick={() => setOnly(k)}>
            {k === 'todos' ? 'Todos' : k === 'pendientes' ? 'Sin leer' : 'Favoritos'}
          </button>
        ))}
        <span className="mx-1 w-px shrink-0 bg-line" />
        {CATEGORIES.map((c) => (
          <button key={c} className="chip shrink-0" aria-pressed={cat === c} onClick={() => setCat(cat === c ? null : c)}>
            {c}
          </button>
        ))}
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {list.length === 0 && (
          <div className="sm:col-span-2">
            <Empty icon="search" title="Sin resultados" text="Probá con otra palabra o quitá los filtros." />
          </div>
        )}
        {list.map((a) => (
          <button key={a.slug} onClick={() => setOpen(a)} className="card flex flex-col p-5 text-left">
            <span className="flex items-center justify-between text-xs text-muted">
              <span>{a.category}</span>
              <span className="flex items-center gap-1.5">
                {s.prefs.favorites[a.slug] && <Icon name="star" size={14} fill className="text-terra" />}
                {s.prefs.read[a.slug] ? <span className="text-forest">Leído</span> : `${a.minutes} min`}
              </span>
            </span>
            <span className="mt-1.5 text-[17px] font-semibold leading-snug">{a.title}</span>
            <span className="mt-1 line-clamp-3 text-sm text-muted">{a.summary}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Reader({ a, onBack }: { a: Article; onBack: () => void }) {
  const s = useStore();
  useEffect(() => window.scrollTo({ top: 0 }), [a.slug]);
  const read = !!s.prefs.read[a.slug];
  const fav = !!s.prefs.favorites[a.slug];
  return (
    <article className="pb-6">
      <div className="flex items-center justify-between pt-3">
        <button className="-ml-2 flex min-h-11 items-center gap-1 pr-3 text-forest" onClick={onBack}>
          <Icon name="left" size={20} /> Biblioteca
        </button>
        <button className="grid h-11 w-11 place-items-center rounded-full" onClick={() => s.setPrefs({ favorites: { ...s.prefs.favorites, [a.slug]: !fav } })} aria-pressed={fav} aria-label={fav ? 'Quitar de favoritos' : 'Guardar como favorito'}>
          <Icon name="star" fill={fav} className={fav ? 'text-terra' : 'text-muted'} />
        </button>
      </div>
      <p className="mt-3 text-sm text-muted">
        {a.category} · {a.minutes} min de lectura
      </p>
      <h1 className="mt-1 font-serif text-[36px] leading-[1.08] text-forest">{a.title}</h1>
      <p className="mt-3 text-[17px] font-medium">{a.summary}</p>
      <span className="mt-3 inline-block rounded-full bg-sand px-2.5 py-1 text-xs">{EVIDENCE_LABEL[a.evidence]}</span>
      <div className="prose-nn mt-5 max-w-[68ch] text-[17px] leading-[1.65]">
        {a.body.map((p, i) =>
          p.startsWith('## ') ? (
            <h2 key={i} className="mt-6 mb-2 text-xl font-semibold">
              {p.slice(3)}
            </h2>
          ) : (
            <p key={i}>{p}</p>
          ),
        )}
      </div>
      {a.examples.length > 0 && (
        <section className="mt-6 rounded-[22px] bg-sage-soft p-5 text-forest">
          <h2 className="font-semibold">En la práctica</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            {a.examples.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </section>
      )}
      {a.tips.length > 0 && (
        <section className="card mt-4 p-5">
          <h2 className="font-semibold">Para aplicar</h2>
          <ul className="mt-2 space-y-2">
            {a.tips.map((x) => (
              <li key={x} className="flex gap-2">
                <Icon name="check" size={18} className="mt-0.5 shrink-0 text-forest" /> <span>{x}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="mt-6 text-sm">
        <h2 className="font-semibold">Fuentes</h2>
        <ul className="mt-2 space-y-1.5">
          {a.sources.map((src) => (
            <li key={src.label}>
              {src.url && src.url.startsWith('https://') ? (
                <a className="text-forest underline decoration-1 underline-offset-2" href={src.url} target="_blank" rel="noopener noreferrer">
                  {src.label}
                </a>
              ) : (
                <span className="text-muted">{src.label}</span>
              )}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted">Contenido educativo. No reemplaza la consulta con el pediatra.</p>
      </section>
      <button className={`btn mt-6 w-full ${read ? 'btn-ghost' : 'btn-primary'}`} onClick={() => s.setPrefs({ read: { ...s.prefs.read, [a.slug]: read ? 0 : Date.now() } })}>
        <Icon name="check" size={18} /> {read ? 'Marcado como leído' : 'Marcar como leído'}
      </button>
    </article>
  );
}
