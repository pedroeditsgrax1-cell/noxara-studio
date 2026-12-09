// Herramientas de inserción. Elementos y Biblioteca abren su panel junto al lienzo.
import { Circle, ClipboardList, FolderOpen, Image, Keyboard, Music, Palette, PenLine, Shapes, Sparkles, Square, Type, type LucideIcon } from 'lucide-react';
import { setDrawing, useDraw } from '../../state/draw';
import { t } from '../../i18n/es-MX';
import { insertShape, insertText } from '../../state/editor/actions';
import { useEditor, type LeftPanel } from '../../state/editor/store';
import { enEditor } from '../../i18n/pedidos.es-MX';
import { useAppMode } from '../../state/mode';
import { startOnlineWatch, useOnline } from '../orders/online';
import { useEffect } from 'react';

function togglePanel(panel: LeftPanel): void {
  useEditor.setState((state) => ({ leftPanel: state.leftPanel === panel ? null : panel }));
}

interface ToolProps {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
  /** Marca para los recorridos guiados del asistente (mejora, bloque 8). */
  guide?: string;
}

function Tool({ icon: Icon, label, onClick, disabled, pressed, guide }: ToolProps) {
  return (
    <button type="button" aria-label={label} aria-pressed={pressed} title={label} disabled={disabled} className="tool-button" onClick={onClick} data-guia={guide}>
      <Icon size={20} aria-hidden />
      <span className="tool-button-label">{label}</span>
    </button>
  );
}

export function ToolRail() {
  const readOnly = useEditor((state) => state.readOnly);
  const leftPanel = useEditor((state) => state.leftPanel);
  const drawing = useDraw((state) => state.on);
  const sale = useAppMode((state) => state.mode) === 'venta';
  const newOnline = useOnline((state) => state.newCount);
  useEffect(() => {
    if (sale) startOnlineWatch();
  }, [sale]);
  return (
    <nav
      aria-label={t.editor.tools.label}
      data-guia="herramientas-editor"
      className="rail flex flex-none flex-row items-center gap-1 overflow-x-auto p-1 md:w-[72px] md:flex-col md:overflow-x-visible md:overflow-y-auto"
    >
      <Tool icon={Square} label={t.editor.tools.rect} disabled={readOnly} onClick={() => insertShape('rect')} />
      <Tool icon={Circle} label={t.editor.tools.ellipse} disabled={readOnly} onClick={() => insertShape('ellipse')} />
      <Tool icon={Type} label={t.editor.tools.text} disabled={readOnly} onClick={insertText} guide="texto" />
      {/* Versión 1.2.2: lápiz, pincel y marcador a mano libre. */}
      <Tool icon={PenLine} label="Dibujar" disabled={readOnly} pressed={drawing} onClick={() => setDrawing(!drawing)} />
      <Tool
        icon={Image}
        label={t.editor.tools.image}
        guide="imagen"
        disabled={readOnly}
        onClick={() => useEditor.setState({ imagePicker: { mode: 'insert' } })}
      />
      <Tool
        icon={Shapes}
        label={t.editor.tools.elements}
        pressed={leftPanel === 'elements'}
        onClick={() => togglePanel('elements')}
      />
      <Tool
        icon={FolderOpen}
        label={t.editor.tools.library}
        pressed={leftPanel === 'library'}
        onClick={() => togglePanel('library')}
      />
      {/* Versión 1.2.4: pedidos en línea mientras se hacen los pines (solo Diseño y venta). */}
      {sale && (
        <Tool
          icon={ClipboardList}
          label={newOnline > 0 ? `${enEditor.tool} (${newOnline})` : enEditor.tool}
          pressed={leftPanel === 'orders'}
          onClick={() => togglePanel('orders')}
          guide="pedidos"
        />
      )}
      {/* Mejora, bloque 5: títulos animados y estilos de subtítulo, y el kit de marca. */}
      <Tool icon={Sparkles} label={t.redes.panelTexts} pressed={leftPanel === 'texts'} onClick={() => togglePanel('texts')} />
      <Tool icon={Palette} label={t.redes.brand.tool} pressed={leftPanel === 'brand'} onClick={() => togglePanel('brand')} guide="marca" />
      {/* Mejora, bloque 7: música y efectos de sonido propios. */}
      <Tool icon={Music} label={t.pro.audioTool} pressed={leftPanel === 'audio'} onClick={() => togglePanel('audio')} guide="musica" />
      <div className="md:mt-auto">
        <Tool
          icon={Keyboard}
          label={t.editor.tools.shortcuts}
          onClick={() => useEditor.setState({ shortcutsOpen: true })}
        />
      </div>
    </nav>
  );
}
