// Panel «¿En qué te ayudo?» (mejora, bloque 8). Se descarga al abrirlo. Tres secciones: preguntar
// (buscador sobre la ayuda propia, sin conexión), recorridos guiados y el buzón. Arriba, la
// sugerencia de la pantalla actual si la hay. Nada de lo que se escribe sale del equipo, salvo lo
// que se envía desde el buzón.
import { ArrowLeft, Lightbulb, LifeBuoy, Mailbox, Route, Search, X } from 'lucide-react';
import { useId, useLayoutEffect, useMemo, useRef, type KeyboardEvent } from 'react';
import { HELP_ARTICLES, HELP_SECTIONS } from '../../assistant/articles';
import type { Tip } from '../../assistant/tips';
import { TOURS } from '../../assistant/tours';
import { buildIndex, confident, searchHelp, type HelpArticle } from '../../core/assistant/search';
import { t } from '../../i18n/es-MX';
import { closeAssistant, dismissTip, openAssistant, startTour, useAssistant, type AssistantTab } from '../../state/assistant';
import { toastSuccess } from '../../state/toasts';
import { Button, IconButton } from '../../ui/Button';
import { cn } from '../../ui/cn';
import { FeedbackForm } from '../feedback/FeedbackForm';
import { useContextTips } from './AssistantButton';

const copy = t.asistente;
const INDEX = buildIndex(HELP_ARTICLES);
const BY_ID = new Map(HELP_ARTICLES.map((article) => [article.id, article]));
const POPULAR = ['crear-diseno', 'quitar-fondo', 'linea-tiempo', 'subtitulos-automaticos', 'exportar', 'instalar'];
const TABS: readonly AssistantTab[] = ['ask', 'tours', 'inbox'];
const TAB_ICONS = { ask: Search, tours: Route, inbox: Mailbox } as const;

function showArticle(id: string | null): void {
  useAssistant.setState({ article: id });
}

function TipCard({ tip }: { tip: Tip }) {
  const run = () => {
    if (tip.tour) startTour(tip.tour);
    else if (tip.article) showArticle(tip.article);
  };
  return (
    <aside className="assistant-tip" aria-label={copy.tipTitle} data-sugerencia-id={tip.id}>
      <p className="flex items-center gap-1.5 text-xs font-medium text-highlight">
        <Lightbulb size={14} aria-hidden />
        {copy.tipTitle}
      </p>
      <p className="mt-1 text-sm">{tip.text}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {(tip.tour || tip.article) && (
          <Button variant="outline" className="min-h-8! px-3!" onClick={run}>
            {tip.tour ? copy.tipTour : copy.tipAction}
          </Button>
        )}
        <Button
          variant="ghost"
          className="min-h-8! px-2!"
          onClick={() => {
            void dismissTip(tip.id);
            toastSuccess(copy.tipDismissed);
          }}
          data-cerrar-sugerencia=""
        >
          {copy.tipDismiss}
        </Button>
      </div>
    </aside>
  );
}

function ArticleLink({ article }: { article: HelpArticle }) {
  return (
    <li>
      <button type="button" className="assistant-link" onClick={() => showArticle(article.id)} data-articulo={article.id}>
        <span className="font-medium">{article.title}</span>
        <span className="mt-0.5 block text-xs text-muted">{article.summary}</span>
      </button>
    </li>
  );
}

function ArticleBody({ article, headingLevel = 3 }: { article: HelpArticle; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const related = (article.related ?? []).map((id) => BY_ID.get(id)).filter((item): item is HelpArticle => Boolean(item));
  return (
    <article className="grid gap-3" data-articulo-abierto={article.id}>
      <div>
        <p className="text-xs text-muted">{article.section}</p>
        <Heading className="text-base font-semibold">{article.title}</Heading>
      </div>
      <p className="text-sm">{article.summary}</p>
      {article.steps.length > 0 && (
        <div>
          <p className="text-xs font-medium text-muted">{copy.steps}</p>
          <ol className="assistant-steps">
            {article.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
      )}
      {article.tour && (
        <div>
          <Button variant="primary" className="min-h-9!" onClick={() => startTour(article.tour as string)} data-recorrido-articulo={article.tour}>
            <Route size={15} aria-hidden />
            {copy.startTour}
          </Button>
        </div>
      )}
      {related.length > 0 && (
        <div>
          <p className="text-xs font-medium text-muted">{copy.related}</p>
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {related.map((item) => (
              <li key={item.id}>
                <button type="button" className="chip" onClick={() => showArticle(item.id)}>
                  {item.title}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </article>
  );
}

function Results({ query }: { query: string }) {
  const hits = useMemo(() => searchHelp(INDEX, query), [query]);
  const sure = confident(hits, query);
  const [first, ...rest] = hits;
  return (
    <div className="grid gap-4" data-resultados={hits.length} data-seguro={sure || undefined}>
      <p className="sr-only" role="status">
        {hits.length > 0 ? copy.resultsCount(hits.length) : copy.noResultsStatus}
      </p>
      {!first && (
        <div className="border-l-2 border-accent py-1 pl-4" data-sin-respuesta="">
          <p className="font-semibold">{copy.noAnswerTitle}</p>
          <p className="mt-1 text-sm text-muted">{copy.noAnswerBody}</p>
          <Button variant="outline" className="mt-3 min-h-9!" onClick={() => openAssistant('inbox')}>
            <Mailbox size={15} aria-hidden />
            {copy.inboxOpen}
          </Button>
        </div>
      )}
      {first && sure && (
        <section className="grid gap-2">
          <h2 className="rule-label">{copy.answerTitle}</h2>
          <div className="border border-line bg-raised p-3">
            <ArticleBody article={first.article} />
          </div>
        </section>
      )}
      {first && (
        <section className="grid gap-2">
          <h2 className="text-xs font-medium text-muted">{sure ? copy.alsoTitle : copy.lowConfidence}</h2>
          <ul className="grid gap-1">
            {(sure ? rest : hits).map((hit) => (
              <ArticleLink key={hit.article.id} article={hit.article} />
            ))}
          </ul>
        </section>
      )}
      {!first && <Browse />}
    </div>
  );
}

function Browse() {
  const popular = POPULAR.map((id) => BY_ID.get(id)).filter((item): item is HelpArticle => Boolean(item));
  return (
    <div className="grid gap-4">
      <section className="grid gap-2">
        <h2 className="text-xs font-medium text-muted">{copy.popularTitle}</h2>
        <ul className="flex flex-wrap gap-1.5">
          {popular.map((article) => (
            <li key={article.id}>
              <button type="button" className="chip" onClick={() => showArticle(article.id)}>
                {article.title}
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section className="grid gap-1">
        <h2 className="text-xs font-medium text-muted">{copy.browseTitle}</h2>
        {Object.values(HELP_SECTIONS).map((section) => (
          <details key={section} className="assistant-section">
            <summary>{section}</summary>
            <ul className="grid gap-1 pt-1">
              {HELP_ARTICLES.filter((article) => article.section === section).map((article) => (
                <ArticleLink key={article.id} article={article} />
              ))}
            </ul>
          </details>
        ))}
      </section>
    </div>
  );
}

function AskTab() {
  const query = useAssistant((state) => state.query);
  const articleId = useAssistant((state) => state.article);
  const article = articleId ? BY_ID.get(articleId) : undefined;
  const tips = useContextTips();
  const hintId = useId();
  return (
    <div className="grid gap-4">
      {tips.slice(0, 1).map((tip) => (
        <TipCard key={tip.id} tip={tip} />
      ))}
      {article ? (
        <div className="grid gap-3">
          <div>
            <Button variant="ghost" className="min-h-8! px-1!" onClick={() => showArticle(null)} data-volver-busqueda="">
              <ArrowLeft size={15} aria-hidden />
              {copy.back}
            </Button>
          </div>
          <ArticleBody article={article} headingLevel={2} />
        </div>
      ) : (
        <>
          <div>
            <label htmlFor={`${hintId}-campo`} className="mb-1.5 block text-xs font-medium text-muted">
              {copy.searchLabel}
            </label>
            <div className="relative">
              <Search size={15} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
              <input
                id={`${hintId}-campo`}
                type="search"
                value={query}
                autoComplete="off"
                spellCheck={false}
                placeholder={copy.searchPlaceholder}
                aria-describedby={hintId}
                className="assistant-search"
                onChange={(event) => useAssistant.setState({ query: event.target.value })}
                data-autofocus=""
                data-asistente-pregunta=""
              />
            </div>
            <p id={hintId} className="mt-1.5 text-xs text-muted">
              {copy.searchHint}
            </p>
          </div>
          {query.trim() ? <Results query={query} /> : <Browse />}
        </>
      )}
      <p className="text-xs text-muted">{copy.onlyHelp}</p>
    </div>
  );
}

function ToursTab() {
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted">{copy.toursLead}</p>
      <ul className="grid gap-2">
        {TOURS.map((tour) => (
          <li key={tour.id} className="flex items-center justify-between gap-3 border border-line bg-raised p-3">
            <div className="min-w-0">
              <p className="font-medium">{tour.title}</p>
              <p className="text-xs text-muted">
                {tour.summary} · {copy.tourSteps(tour.steps.length)}
              </p>
            </div>
            <Button variant="outline" className="min-h-9! flex-none px-3!" onClick={() => startTour(tour.id)} aria-label={`${copy.tourStart}: ${tour.title}`} data-recorrido={tour.id}>
              {copy.tourStart}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function AssistantPanel() {
  const ref = useRef<HTMLDialogElement>(null);
  const tab = useAssistant((state) => state.tab);
  const pending = useAssistant((state) => state.pending);
  const titleId = useId();
  const baseId = useId();

  // Como `ui/Dialog`: atrapa el foco, Esc cierra y el foco vuelve al botón que lo abrió.
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
      dialog.querySelector<HTMLElement>('[role="tabpanel"] [data-autofocus]')?.focus();
    }
    return () => dialog?.close();
  }, []);

  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = TABS.indexOf(tab);
    let next = index;
    if (event.key === 'ArrowRight') next = (index + 1) % TABS.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = TABS.length - 1;
    else return;
    event.preventDefault();
    useAssistant.setState({ tab: TABS[next] as AssistantTab });
    ref.current?.querySelector<HTMLElement>(`#${CSS.escape(`${baseId}-tab-${TABS[next]}`)}`)?.focus();
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className="assistant-sheet"
      onCancel={(event) => {
        event.preventDefault();
        closeAssistant();
      }}
      onMouseDown={(event) => {
        if (event.target === ref.current) closeAssistant();
      }}
      data-asistente=""
    >
      <div className="assistant-frame animate-rise">
        <header className="flex flex-none items-start gap-3 border-b border-line py-3 pr-2 pl-4">
          <LifeBuoy size={20} aria-hidden className="mt-1 flex-none text-highlight" />
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-base font-semibold">
              {copy.title}
            </h2>
            <p className="text-xs text-muted">{copy.lead}</p>
          </div>
          <IconButton label={copy.close} onClick={closeAssistant}>
            <X size={18} aria-hidden />
          </IconButton>
        </header>
        <div role="tablist" aria-label={copy.tabsLabel} className="assistant-tabs" onKeyDown={onTabKey}>
          {TABS.map((value) => {
            const Icon = TAB_ICONS[value];
            const selected = value === tab;
            return (
              <button
                key={value}
                id={`${baseId}-tab-${value}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`${baseId}-panel`}
                tabIndex={selected ? 0 : -1}
                className={cn('assistant-tab', selected && 'assistant-tab-on')}
                onClick={() => useAssistant.setState({ tab: value })}
                data-pestana-asistente={value}
              >
                <Icon size={15} aria-hidden />
                {copy.tabs[value]}
                {value === 'inbox' && pending > 0 && <span className="assistant-count">{pending}</span>}
              </button>
            );
          })}
        </div>
        <div id={`${baseId}-panel`} role="tabpanel" aria-labelledby={`${baseId}-tab-${tab}`} className="assistant-body">
          {tab === 'ask' && <AskTab />}
          {tab === 'tours' && <ToursTab />}
          {tab === 'inbox' && (
            <div className="grid gap-2">
              <h3 className="text-base font-semibold">{copy.inboxTitle}</h3>
              <FeedbackForm />
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
