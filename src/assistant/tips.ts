// Sugerencias del asistente según la pantalla (mejora, bloque 8). Puro y pequeño: va en el trozo
// principal para poder marcar el botón de ayuda sin descargar toda la ayuda.
// Solo se marcan con un punto en el botón «Ayuda» y se leen al abrirlo: nunca saltan encima de lo
// que la persona hace. Cada una se puede cerrar para siempre.

export type AssistantContext = 'home' | 'projects' | 'templates' | 'library' | 'tools' | 'settings' | 'editor' | 'video' | 'other';

export interface Tip {
  id: string;
  context: AssistantContext;
  text: string;
  /** Artículo de la ayuda que lo explica. */
  article?: string;
  /** Recorrido guiado que lo enseña. */
  tour?: string;
}

/** En qué parte de la app está la persona. `video`: editor con la línea de tiempo en modo video o abierta. */
export function contextFor(pathname: string, flags: { video: boolean }): AssistantContext {
  if (pathname.startsWith('/proyecto/')) return flags.video ? 'video' : 'editor';
  if (pathname === '/' || pathname === '') return 'home';
  if (pathname.startsWith('/proyectos') || pathname.startsWith('/papelera')) return 'projects';
  if (pathname.startsWith('/plantillas')) return 'templates';
  if (pathname.startsWith('/biblioteca')) return 'library';
  if (pathname.startsWith('/herramientas')) return 'tools';
  if (pathname.startsWith('/configuracion')) return 'settings';
  return 'other';
}

export const TIPS: readonly Tip[] = [
  { id: 'inicio-primer-diseno', context: 'home', text: '¿Primera vez aquí? El recorrido «Tu primer diseño» te enseña lo básico en un minuto.', tour: 'primer-diseno' },
  { id: 'inicio-instalar', context: 'home', text: 'Puedes instalar NOXARA como app para abrirla en su propia ventana y usarla sin conexión.', tour: 'instalar', article: 'instalar' },
  { id: 'proyectos-noxara', context: 'projects', text: 'Guarda tus proyectos importantes como archivo .noxara: es tu copia para otra computadora o la app de Windows.', article: 'noxara' },
  { id: 'plantillas-categorias', context: 'templates', text: 'Filtra por categoría para ver solo historias, carruseles, anuncios o videos verticales.', article: 'plantillas' },
  { id: 'biblioteca-arrastrar', context: 'library', text: 'Arrastra fotos, videos, audio o fuentes a la ventana para importarlos de una vez.', article: 'imagenes-biblioteca' },
  { id: 'herramientas-fondo', context: 'tools', text: 'Quitar fondo descarga su modelo una sola vez y después funciona sin conexión.', tour: 'quitar-fondo', article: 'quitar-fondo' },
  { id: 'configuracion-persistente', context: 'settings', text: 'Activa el almacenamiento persistente para que el navegador no borre tus proyectos si se queda sin espacio.', article: 'almacenamiento' },
  { id: 'editor-clic-derecho', context: 'editor', text: 'Clic derecho (o mantener pulsado) sobre cualquier objeto abre un menú con casi todo: posición, capas, voltear, quitar fondo…', article: 'menu-contextual' },
  { id: 'editor-exportar', context: 'editor', text: 'Cuando termines, «Exportar» descarga un PNG al momento; el botón de al lado tiene JPG, PDF, SVG y video.', tour: 'exportar', article: 'exportar' },
  { id: 'video-momentos', context: 'video', text: '¿Video largo? «Momentos» propone los mejores tramos para un video corto de 15, 30 o 60 s.', tour: 'video', article: 'momentos' },
  { id: 'video-subtitulos', context: 'video', text: 'Los subtítulos automáticos escriben lo que se dice en tu video, en tu equipo y sin pagar.', article: 'subtitulos-automaticos' },
  { id: 'video-musica', context: 'video', text: '«Música y sonidos» crea música propia que baja sola cuando hay voz.', article: 'musica' },
];

/** Sugerencias que tocan ahora: de esta pantalla, sin las cerradas y solo si están activadas. */
export function tipsFor(context: AssistantContext, prefs: { enabled: boolean; dismissed: readonly string[] }): Tip[] {
  if (!prefs.enabled) return [];
  return TIPS.filter((tip) => tip.context === context && !prefs.dismissed.includes(tip.id));
}
