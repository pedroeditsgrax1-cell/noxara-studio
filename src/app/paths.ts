// Rutas de la app, en español porque se ven en la barra de direcciones.
export const paths = {
  /** Versión 1.2.3: menú principal con los cuatro modos. */
  lobby: '/',
  /** Inicio del modo elegido. */
  home: '/inicio',
  create: '/nuevo',
  projects: '/proyectos',
  templates: '/plantillas',
  library: '/biblioteca',
  tools: '/herramientas',
  upscale: '/herramientas/ampliar',
  upscaleAsset: (id: string) => `/herramientas/ampliar?recurso=${encodeURIComponent(id)}`,
  /** «Recortar, mejorar y ampliar» con la superresolución ya elegida (2x) o a 1x (restaurar). */
  upscaleAi: '/herramientas/ampliar?metodo=ia',
  restore: '/herramientas/ampliar?metodo=ia&factor=1',
  aiTools: '/herramientas/ia',
  background: '/herramientas/ia/quitar-fondo',
  backgroundAsset: (id: string) => `/herramientas/ia/quitar-fondo?recurso=${encodeURIComponent(id)}`,
  expand: '/herramientas/ia/expandir',
  expandAsset: (id: string) => `/herramientas/ia/expandir?recurso=${encodeURIComponent(id)}`,
  /** Versión 1.2.3: pedidos, precios y catálogo (modo Diseño y venta). */
  orders: '/pedidos',
  trash: '/papelera',
  settings: '/configuracion',
  project: (id: string) => `/proyecto/${encodeURIComponent(id)}`,
  /** Versión 1.2.3: Oficina. */
  sheet: (id: string) => `/hoja/${encodeURIComponent(id)}`,
  doc: (id: string) => `/documento/${encodeURIComponent(id)}`,
};
