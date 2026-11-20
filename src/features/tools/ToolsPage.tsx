import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/es-MX';
import { PageBody, PageHeader } from '../../ui/Bits';
import { usePageTitle } from '../../ui/hooks';
import { CURRENT_STAGE, TOOL_STAGES, type ToolEntry, type ToolStage } from './catalog';

function AvailableTool({ tool, to }: { tool: ToolEntry; to: string }) {
  return (
    <li>
      <Link to={to} className="group flex items-baseline justify-between gap-4 py-2.5">
        <span className="min-w-0">
          <span className="block text-sm font-medium group-hover:text-soft">{tool.name}</span>
          <span className="block text-xs text-muted">{tool.detail}</span>
        </span>
        <span className="flex flex-none items-center gap-1 text-xs text-highlight">
          {t.tools.available}
          <ArrowUpRight size={13} aria-hidden />
        </span>
      </Link>
    </li>
  );
}

/** Fila sin interacción: informa, no aparenta ser un botón. */
function UpcomingTool({ tool, stage }: { tool: ToolEntry; stage: number }) {
  return (
    <li className="flex items-baseline justify-between gap-4 py-2.5">
      <span className="min-w-0">
        <span className="block text-sm text-muted">{tool.name}</span>
        <span className="block text-xs text-muted">{tool.detail}</span>
      </span>
      <span className="flex-none text-xs text-muted">{stage <= CURRENT_STAGE ? t.ai.unavailable : t.tools.notAvailable(stage)}</span>
    </li>
  );
}

function Stage({ stage }: { stage: ToolStage }) {
  const available = stage.tools.some((tool) => tool.to);
  return (
    <section className="grid gap-2 border-t border-line py-6 md:grid-cols-[72px_220px_minmax(0,1fr)] md:gap-6">
      <p className={`font-display text-3xl font-semibold ${available ? 'text-highlight' : 'text-muted'}`}>
        <span className="sr-only">{t.tools.stageLabel(stage.stage)}</span>
        <span aria-hidden>{String(stage.stage).padStart(2, '0')}</span>
      </p>
      <h2 className="text-base font-semibold md:pt-1.5">{stage.title}</h2>
      <ul className="divide-y divide-line">
        {stage.tools.map((tool) =>
          tool.to ? (
            <AvailableTool key={tool.name} tool={tool} to={tool.to} />
          ) : (
            <UpcomingTool key={tool.name} tool={tool} stage={stage.stage} />
          ),
        )}
      </ul>
    </section>
  );
}

export function ToolsPage() {
  usePageTitle(t.tools.title);
  return (
    <PageBody className="max-w-[1100px]!">
      <PageHeader title={t.tools.title} lead={t.tools.lead} />
      {TOOL_STAGES.map((stage) => (
        <Stage key={stage.stage} stage={stage} />
      ))}
    </PageBody>
  );
}
