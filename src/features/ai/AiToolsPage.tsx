// Apartado de IA (ficha 4.8): las 12 herramientas con su estado real. Lo disponible enlaza a donde
// funciona; lo que no, lo dice y explica por qué, sin botón.
import { ArrowUpRight, Cpu } from 'lucide-react';
import { Link } from 'react-router-dom';
import { paths } from '../../app/paths';
import { t } from '../../i18n/es-MX';
import { PageBody, PageHeader } from '../../ui/Bits';
import { usePageTitle } from '../../ui/hooks';
import { AI_TOOLS, type AiTool } from './catalog';

function AvailableCard({ tool, to }: { tool: AiTool; to: string }) {
  return (
    <li className="border border-control bg-tint hover:border-highlight">
      <Link to={to} className="group flex h-full flex-col gap-2 p-4" aria-label={t.ai.open(tool.name)} data-ai-tool={tool.id}>
        <span className="flex items-start justify-between gap-3">
          <span className="text-base font-semibold group-hover:text-soft">{tool.name}</span>
          <span className="flex flex-none items-center gap-1 text-xs text-highlight">
            {tool.inEditor ? t.ai.inEditor : t.ai.available}
            <ArrowUpRight size={13} aria-hidden />
          </span>
        </span>
        <span className="text-sm text-muted">{tool.detail}</span>
        {tool.model && (
          <span className="mt-auto flex items-center gap-1 pt-1 text-xs text-soft">
            <Cpu size={13} aria-hidden />
            {tool.model}
          </span>
        )}
      </Link>
    </li>
  );
}

/** Sin interacción: informa, no aparenta ser un botón. */
function UnavailableCard({ tool }: { tool: AiTool }) {
  return (
    <li className="flex flex-col gap-2 border border-dashed border-line p-4" data-ai-tool={tool.id} data-ai-unavailable="">
      <span className="flex items-start justify-between gap-3">
        <span className="text-base font-semibold text-muted">{tool.name}</span>
        <span className="flex-none text-xs text-muted">{t.ai.unavailable}</span>
      </span>
      <span className="text-sm text-muted">{tool.detail}</span>
    </li>
  );
}

export function AiToolsPage() {
  usePageTitle(t.ai.title);
  const available = AI_TOOLS.filter((tool) => tool.to);
  const missing = AI_TOOLS.filter((tool) => !tool.to);
  return (
    <PageBody className="max-w-[1100px]!">
      <PageHeader title={t.ai.title} lead={t.ai.lead} />
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-ai="disponibles">
        {available.map((tool) => (
          <AvailableCard key={tool.id} tool={tool} to={tool.to as string} />
        ))}
      </ul>
      <h2 className="mt-8 mb-3 text-base font-semibold">{t.ai.unavailable}</h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-ai="no-disponibles">
        {missing.map((tool) => (
          <UnavailableCard key={tool.id} tool={tool} />
        ))}
      </ul>
      <p className="mt-8 text-sm text-muted">
        {t.ai.modelsHint}{' '}
        <Link to={paths.settings} className="text-highlight underline-offset-2 hover:underline">
          {t.ai.models}
        </Link>
      </p>
    </PageBody>
  );
}
