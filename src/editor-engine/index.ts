// Adaptador público del motor. El resto de la app solo importa desde aquí:
// Fabric no sale de esta carpeta.
export { createEngine } from './engine';
export { pageHasEdits, renderPageBlob, renderPagePixels, renderPagePng, type BlobOptions, type BlobType, type RenderOptions } from './render-page';
export type { SvgExportOptions, SvgFontSource, SvgIssue, SvgPage } from './svg-export';
/** La exportación a SVG (Etapa 10) llega en un trozo aparte, solo al usarla. */
export const loadSvgExport = () => import('./svg-export');
export { FrameRenderer, type FrameRendererOptions } from './frame-renderer';
export { VideoStore, releaseVideo, seekVideo, videoReady } from './video-store';
export type { EditorEngine, EngineCallbacks, HelperOptions, LiveGeometry, PageContext, StepKey, Viewport } from './types';
