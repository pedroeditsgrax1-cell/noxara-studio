// Capa de vista previa sobre el lienzo (Etapa 9): mientras se reproduce o se arrastra el
// cabezal, muestra el fotograma exacto que saldrá en el vídeo. Tocarla vuelve a editar.
import { Pencil } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { PreviewController } from '../../animation/preview';
import { t } from '../../i18n/es-MX';
import { useAnimation } from '../../state/animation';
import { currentPage, useEditor, useViewport } from '../../state/editor/store';
import { getAsset } from '../../storage/assets';
import { exitPreview, registerPreview, togglePlay } from './controller';

const loadAsset = async (id: string) => (await getAsset(id))?.blob;

export function PreviewOverlay() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controllerRef = useRef<PreviewController | null>(null);
  const previewing = useAnimation((state) => state.previewing);
  const playing = useAnimation((state) => state.playing);
  const time = useAnimation((state) => state.time);
  const doc = useEditor((state) => state.doc);
  const page = useEditor((state) => currentPage(state));
  const { zoom, panX, panY } = useViewport();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const controller = new PreviewController(loadAsset, canvas);
    controllerRef.current = controller;
    registerPreview(controller);
    return () => {
      registerPreview(null);
      controller.dispose();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const controller = controllerRef.current;
    if (controller && doc) controller.cssSize = () => ({ width: doc.width * zoom, height: doc.height * zoom });
  }, [doc, zoom]);

  // Fotograma exacto del cabezal cuando no se reproduce.
  useEffect(() => {
    const controller = controllerRef.current;
    if (!controller || !previewing || playing || !doc || !page) return;
    void controller.prepare(doc, page, doc.width * zoom).then(() => controller.show(time));
  }, [previewing, playing, doc, page, time, zoom]);

  // Cambiar de página o salir de la vista previa para la reproducción.
  useEffect(() => {
    if (!previewing) controllerRef.current?.stop();
  }, [previewing]);
  useEffect(() => () => controllerRef.current?.stop(), [page?.id]);

  useEffect(() => {
    if (!previewing) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      // Dentro de una ventana o un menú, Esc es suyo (mejora, bloque 2: la de subtítulos).
      if (document.querySelector('dialog[open]') || target?.closest('[role="menu"]')) return;
      if (event.key === 'Escape') {
        event.stopPropagation();
        event.preventDefault();
        exitPreview();
      } else if (event.key === ' ' && !target?.closest('button, [role="slider"]')) {
        event.stopPropagation();
        event.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [previewing]);

  const style = doc
    ? { left: `${panX}px`, top: `${panY}px`, width: `${doc.width * zoom}px`, height: `${doc.height * zoom}px` }
    : undefined;

  return (
    <>
      <canvas
        ref={canvasRef}
        className="preview-canvas"
        style={style}
        hidden={!previewing}
        data-vista-previa=""
        aria-hidden
        onPointerDown={(event) => {
          event.preventDefault();
          exitPreview();
        }}
      />
      {previewing && (
        <div className="preview-badge" role="status" data-vista-previa-aviso="">
          <span className="min-w-0 truncate">{t.animation.previewing}</span>
          <button type="button" className="preview-badge-button" onClick={exitPreview}>
            <Pencil size={13} aria-hidden />
            {t.animation.backToEdit}
          </button>
        </div>
      )}
    </>
  );
}
