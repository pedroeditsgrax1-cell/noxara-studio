// Recorridos guiados (mejora, bloque 8): señalan los botones reales de la app paso a paso.
// Cada paso busca su botón con `target` (varios selectores separados por coma: gana el primero que
// se vea). Los botones llevan `data-guia="…"` o atributos que ya existían. Si un botón no está a la
// vista, el paso se explica en el centro de la pantalla con `fallback` y se puede seguir: nadie se
// queda atascado. La prueba `content.test.ts` comprueba que cada selector existe en el código.

export type TourPrepare = 'open-timeline' | 'open-panel';
export type TourAction = 'open-export';

export interface TourStep {
  title: string;
  text: string;
  /** Botón que se señala. Sin `target`, el paso es solo una explicación. */
  target?: string;
  /** Pantalla donde vive el botón. Fuera del editor, los pasos `editor` esperan con un aviso. */
  where?: 'editor' | 'shell' | 'any';
  /** Lo que se abre antes de buscar el botón (si la persona está en el editor). */
  prepare?: TourPrepare;
  /** Explicación si el botón no está a la vista. */
  fallback?: string;
  /** Botón extra del paso, que hace la acción y termina el recorrido. */
  action?: { kind: TourAction; label: string };
}

export interface Tour {
  id: string;
  title: string;
  summary: string;
  steps: readonly TourStep[];
}

const EXPORT = '[data-guia="exportar"]';
const MORE = '[data-guia="mas-acciones"]';

export const TOURS: readonly Tour[] = [
  {
    id: 'primer-diseno',
    title: 'Tu primer diseño',
    summary: 'De la pantalla de inicio a descargar tu diseño.',
    steps: [
      {
        title: 'Crear',
        text: 'Todo empieza aquí: «Crear» te enseña todos los tamaños listos y uno personalizado.',
        target: '[data-guia="crear"]',
        where: 'shell',
        fallback: 'Fuera del editor, arriba a la derecha está «Crear». Si ya estás editando un diseño, sigue con «Siguiente».',
      },
      {
        title: 'Formatos rápidos',
        text: 'En Inicio también puedes tocar un formato (publicación, historia, video…) y el editor se abre con ese tamaño. Elige uno para seguir.',
        target: '[data-guia="formatos"]',
        where: 'shell',
        fallback: 'Los formatos rápidos están en Inicio. Crea o abre un diseño y te señalo lo siguiente.',
      },
      {
        title: 'Herramientas',
        text: 'Con esta barra añades texto, formas, fotos, elementos, tus recursos, textos listos, tu marca y música.',
        target: '[data-guia="herramientas-editor"]',
        where: 'editor',
      },
      {
        title: 'Texto',
        text: 'Pulsa «Texto» para añadir uno. Doble clic sobre él para escribir.',
        target: '[data-guia="texto"]',
        where: 'editor',
      },
      {
        title: 'Propiedades',
        text: 'Con algo elegido, aquí cambias color, tipografía, tamaño y más. Lo más usado va primero.',
        target: '[data-guia="panel"], [data-guia="abrir-panel"]',
        where: 'editor',
        prepare: 'open-panel',
      },
      {
        title: 'Se guarda solo',
        text: 'No tienes que guardar: aquí ves «Guardando…» y «Guardado». Ctrl + Z deshace.',
        target: '[data-guia="guardado"]',
        where: 'editor',
      },
      {
        title: 'Exportar',
        text: 'Cuando termines, «Exportar» descarga tu diseño. ¡Listo!',
        target: EXPORT,
        where: 'editor',
      },
    ],
  },
  {
    id: 'publicacion',
    title: 'Hacer una publicación',
    summary: 'Desde una plantilla de redes hasta tu imagen lista.',
    steps: [
      {
        title: 'Plantillas',
        text: 'Abre «Plantillas»: hay diseños originales para publicaciones, historias, carruseles y anuncios.',
        target: 'nav a[href="/plantillas"]',
        where: 'shell',
        fallback: 'Sal del editor con la flecha de arriba a la izquierda y abre «Plantillas» en la navegación.',
      },
      {
        title: 'Categorías',
        text: 'Filtra por categoría para ver solo lo que necesitas. Luego pulsa una plantilla y «Usar esta plantilla».',
        target: '[data-guia="categorias-plantillas"]',
        where: 'shell',
        fallback: 'En «Plantillas», filtra por categoría y pulsa «Usar esta plantilla» en la que te guste.',
      },
      {
        title: 'Tu marca',
        text: 'Ya en el editor, «Marca» aplica tus colores, tipografías y logo con un clic.',
        target: '[data-guia="marca"]',
        where: 'editor',
      },
      {
        title: 'Textos y fotos',
        text: 'Doble clic en un texto para cambiarlo. Para cambiar una foto, clic derecho sobre ella → «Reemplazar imagen».',
        target: '#lienzo-noxara',
        where: 'editor',
      },
      {
        title: 'Descargar',
        text: '«Exportar» descarga un PNG. Un carrusel de varias páginas sale junto en un ZIP desde la ventana de otros formatos.',
        target: EXPORT,
        where: 'editor',
      },
    ],
  },
  {
    id: 'foto',
    title: 'Editar una foto',
    summary: 'Añadir una foto, retocarla y borrar partes.',
    steps: [
      {
        title: 'Añadir una foto',
        text: 'Pulsa «Imagen» e importa una foto: se pone en la página y queda en tu biblioteca.',
        target: '[data-guia="imagen"]',
        where: 'editor',
      },
      {
        title: 'Abrir la edición de foto',
        text: 'Doble clic sobre la foto (o «Editar foto» en la barra flotante) abre sus herramientas: ajustes, filtros, recorte, perspectiva, máscara, borrador y eliminar objetos.',
        target: '#lienzo-noxara',
        where: 'editor',
      },
      {
        title: 'Propiedades de la foto',
        text: 'Con la foto elegida, el panel también tiene «Editar foto» y «Quitar fondo». Al terminar pulsa «Listo» o Esc: el original no cambia.',
        target: '[data-guia="panel"], [data-guia="abrir-panel"]',
        where: 'editor',
        prepare: 'open-panel',
      },
    ],
  },
  {
    id: 'quitar-fondo',
    title: 'Quitar el fondo',
    summary: 'Recortar a una persona u objeto con IA en tu equipo.',
    steps: [
      {
        title: 'Herramientas',
        text: 'Abre «Herramientas». (Dentro del editor es más rápido: clic derecho en una foto → «Quitar fondo».)',
        target: 'nav a[href="/herramientas"]',
        where: 'shell',
        fallback: 'En el editor: elige la foto y pulsa «Quitar fondo» en la barra flotante o en el clic derecho.',
      },
      {
        title: 'Herramientas IA',
        text: 'Aquí están las herramientas de IA. Cada una dice si ya funciona y por qué.',
        target: 'a[href="/herramientas/ia"]',
        where: 'shell',
        fallback: 'En «Herramientas» abre «Herramientas IA».',
      },
      {
        title: 'Quitar fondo',
        text: 'Elige una imagen. La primera vez se descarga el modelo con tu permiso (verás tamaño, origen y licencia) y luego funciona sin conexión.',
        target: 'a[href="/herramientas/ia/quitar-fondo"]',
        where: 'shell',
        fallback: 'En «Herramientas IA» abre «Quitar fondos».',
      },
    ],
  },
  {
    id: 'video',
    title: 'Editar un video',
    summary: 'Línea de tiempo, música, subtítulos y momentos recomendados.',
    steps: [
      {
        title: 'Línea de tiempo',
        text: 'Este botón abre la línea de tiempo. En el celular está en el menú «⋯». En un proyecto de video se abre sola.',
        target: `[data-guia="linea-tiempo-boton"], ${MORE}`,
        where: 'editor',
      },
      {
        title: 'Pistas y clips',
        text: 'Cada fila es una pista (video, imagen, texto, elementos, audio). Arrastra los bordes de un clip para recortarlo y el clip entero para moverlo.',
        target: '[data-linea-tiempo]',
        where: 'editor',
        prepare: 'open-timeline',
      },
      {
        title: 'Añadir',
        text: '«Añadir» pone videos, imágenes, textos o audio al final de su pista.',
        target: '[data-herramienta="anadir"]',
        where: 'editor',
        prepare: 'open-timeline',
      },
      {
        title: 'Cortar',
        text: 'Con un clip elegido, «Cortar en el cabezal» lo divide donde está la línea de reproducción.',
        target: '[data-herramienta="cortar"]',
        where: 'editor',
        prepare: 'open-timeline',
      },
      {
        title: 'Música y sonidos',
        text: 'Música propia en 12 estilos y efectos de sonido, creados en tu equipo y sin licencias de terceros.',
        target: '[data-guia="musica"]',
        where: 'editor',
      },
      {
        title: 'Subtítulos',
        text: 'Escríbelos a mano con sus tiempos o créalos automáticamente con el modelo de voz local.',
        target: '[data-herramienta="subtitulos"]',
        where: 'editor',
        prepare: 'open-timeline',
      },
      {
        title: 'Momentos recomendados',
        text: 'Elige un clip de video y pulsa aquí: la app propone los mejores tramos para un video corto de 15, 30 o 60 s.',
        target: '[data-herramienta="momentos"]',
        where: 'editor',
        prepare: 'open-timeline',
      },
      {
        title: 'Ver el resultado',
        text: 'Reproduce para ver transiciones, efectos y música. Luego exporta en MP4.',
        target: '[data-reproducir]',
        where: 'editor',
        prepare: 'open-timeline',
      },
    ],
  },
  {
    id: 'exportar',
    title: 'Exportar',
    summary: 'Descargar en imagen, PDF o video.',
    steps: [
      {
        title: 'Exportar rápido',
        text: '«Exportar» descarga la página actual en PNG al momento.',
        target: EXPORT,
        where: 'editor',
      },
      {
        title: 'Otros formatos',
        text: 'Aquí eliges JPG, WebP, SVG, PDF, MP4, WebM, GIF o el archivo editable .noxara, con páginas, tamaño, calidad y el peso estimado.',
        target: `[data-guia="exportar-mas"], ${EXPORT}`,
        where: 'editor',
      },
      {
        title: 'Video',
        text: 'En un proyecto con video la ventana empieza en MP4. Si tu navegador no puede crear un formato, te lo dice y te propone otro. Puedes cancelar a mitad.',
        where: 'editor',
        action: { kind: 'open-export', label: 'Abrir la ventana de exportar' },
      },
    ],
  },
  {
    id: 'instalar',
    title: 'Instalar la app',
    summary: 'Abrir NOXARA en su propia ventana y sin conexión.',
    steps: [
      {
        title: 'Instalar app',
        text: 'Pulsa «Instalar app»: NOXARA abrirá en su propia ventana y funcionará sin conexión.',
        target: '[data-instalar-app]',
        where: 'shell',
        fallback:
          'Este navegador no ofrece instalar ahora (o ya está instalada). En Chrome y Edge busca el icono de instalar en la barra de direcciones; en iPhone, en Safari: Compartir → «Añadir a pantalla de inicio».',
      },
      {
        title: 'App para Windows',
        text: 'Si usas Windows, también puedes instalar el programa. Tus proyectos se pasan con archivos .noxara.',
        target: '[data-guia="windows"]',
        where: 'shell',
        fallback: 'El programa para Windows se descarga desde Inicio o Configuración (no aparece si ya lo estás usando).',
      },
      {
        title: 'Versiones nuevas',
        text: 'Cuando publiquemos una mejora verás «Hay una versión nueva · Actualizar». Tus proyectos se quedan como están.',
      },
    ],
  },
];

export function findTour(id: string): Tour | undefined {
  return TOURS.find((tour) => tour.id === id);
}
