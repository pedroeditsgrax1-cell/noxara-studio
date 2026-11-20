// Panel derecho: inspector y capas juntos, la animación (Etapa 9) y el historial de versiones.
import { Clapperboard, History, SlidersHorizontal } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { t } from '../../../i18n/es-MX';
import { useEditor, type PanelTab } from '../../../state/editor/store';
import type { ProjectMeta } from '../../../storage/types';
import { cn } from '../../../ui/cn';
import { AnimatePanel } from '../../timeline/AnimatePanel';
import { Inspector } from './Inspector';
import { LayersPanel } from './LayersPanel';
import { VersionsPanel } from './VersionsPanel';

const TABS: readonly [PanelTab, string, typeof History][] = [
  ['design', t.editor.panels.design, SlidersHorizontal],
  ['animate', t.animation.tab, Clapperboard],
  ['versions', t.editor.versions.title, History],
];

export function SidePanel({ meta }: { meta: ProjectMeta }) {
  const tab = useEditor((state) => state.panelTab);
  // Mejora, bloque 4: al elegir otra cosa el inspector vuelve arriba, donde está lo más usado.
  const selectionKey = useEditor((state) => state.selection.join('|'));
  const inspectorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (inspectorRef.current) inspectorRef.current.scrollTop = 0;
  }, [selectionKey]);
  return (
    <>
      <div role="tablist" aria-label={t.editor.panelsLabel} className="panel-tabs">
        {TABS.map(([value, label, Icon]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            className={cn('panel-tab', tab === value && 'panel-tab-active')}
            onClick={() => useEditor.setState({ panelTab: value })}
          >
            <Icon size={14} aria-hidden />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>
      {tab === 'design' && (
        <>
          {/* En la hoja inferior del celular, las propiedades se llevan casi todo el alto. */}
          <div ref={inspectorRef} className="min-h-0 flex-[1.2] overflow-y-auto max-md:flex-[3]">
            <Inspector />
          </div>
          <div className="flex min-h-0 flex-1 flex-col border-t-2 border-accent">
            <LayersPanel />
          </div>
        </>
      )}
      {tab === 'animate' && (
        <div className="min-h-0 flex-1 overflow-y-auto" data-panel-animar="">
          <AnimatePanel />
        </div>
      )}
      {tab === 'versions' && <VersionsPanel projectId={meta.id} />}
    </>
  );
}
