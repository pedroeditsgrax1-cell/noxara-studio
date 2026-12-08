// Textos de las herramientas para redes (mejora, bloque 5), en español de México.
import type { FontRole } from '../core/brand/kit';
import type { AnimatedTitleId, SubtitleStyleId } from '../core/video/text-presets';

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

export const TEMPLATE_CATEGORIES = [
  'cuadrada',
  'vertical',
  'historia',
  'carrusel',
  'portada-video',
  'anuncio',
  'frase',
  'video-texto',
  'presentacion',
  'impresos',
  'negocio',
  'roblox',
] as const;
export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];

export const redes = {
  // ---- Plantillas ----
  categories: {
    cuadrada: 'Publicación cuadrada',
    vertical: 'Publicación vertical 4:5',
    historia: 'Historia',
    carrusel: 'Carrusel',
    'portada-video': 'Portada de video',
    anuncio: 'Anuncio',
    frase: 'Frase',
    'video-texto': 'Video con texto animado',
    presentacion: 'Presentación',
    impresos: 'Impresos',
    negocio: 'Para vender (cartas, stickers, pines)',
    roblox: 'Roblox (iconos, ropa e interfaz)',
  } satisfies Record<TemplateCategory, string>,
  categoryFilter: 'Filtrar por categoría',
  templateCount: (count: number) => `${count} ${plural(count, 'plantilla', 'plantillas')}`,
  animatedBadge: 'Animada',
  pagesBadge: (count: number) => `${count} páginas`,

  // ---- Textos listos ----
  panelTexts: 'Textos listos',
  titlesTitle: 'Títulos animados',
  titlesHint: 'Se añaden a la página con su animación. Con la línea de tiempo abierta empiezan en el cabezal.',
  titleInsert: (name: string) => `Añadir el título animado «${name}»`,
  titleAdded: (name: string) => `Título «${name}» añadido. Míralo con Reproducir en la línea de tiempo.`,
  titlePlate: 'Fondo de la etiqueta',
  titles: {
    impacto: { label: 'Impacto', main: 'GRAN NOTICIA', second: '' },
    deslizar: { label: 'Deslizar', main: 'Lo nuevo ya llegó', second: '' },
    rebote: { label: 'Rebote', main: '¡Atención!', second: '' },
    acercar: { label: 'Acercar', main: 'Una historia', second: '' },
    giro: { label: 'Giro', main: 'Cambio de planes', second: '' },
    flotar: { label: 'Flotar', main: 'Ligero como el aire', second: '' },
    'dos-lineas': { label: 'Dos líneas', main: 'TEMPORADA NUEVA', second: 'Todo lo que viene este mes' },
    etiqueta: { label: 'Etiqueta', main: 'En vivo hoy', second: '' },
    parpadeo: { label: 'Parpadeo', main: 'Abierto', second: '' },
  } satisfies Record<AnimatedTitleId, { label: string; main: string; second: string }>,
  subtitleStylesTitle: 'Estilos de subtítulo',
  subtitleStylesHint: 'Van a todos los subtítulos de la página. Si no hay, al texto elegido; si tampoco, se crea un subtítulo nuevo.',
  subtitleStyles: {
    clasico: 'Clásico',
    grande: 'Grande con contorno',
    caja: 'Caja de fondo',
    resaltada: 'Palabra resaltada',
    cinta: 'Cinta de color',
    neon: 'Neón',
    minimo: 'Mínimo',
  } satisfies Record<SubtitleStyleId, string>,
  subtitleStyleChoose: (name: string) => `Aplicar el estilo de subtítulo «${name}»`,
  subtitleSample: 'Escribe aquí tu subtítulo',
  subtitleSampleShort: 'Así se ve tu subtítulo',
  subtitleStyleApplied: (name: string, count: number) => `Estilo «${name}» aplicado a ${count} ${plural(count, 'texto', 'textos')}.`,

  // ---- Caja de fondo y palabras resaltadas (inspector de texto) ----
  textBox: 'Caja de fondo',
  textBoxColor: 'Color de la caja',
  textBoxPadding: 'Margen',
  textBoxRadius: 'Redondeo',
  highlight: 'Palabras resaltadas',
  highlightHint: 'Toca las palabras que quieras resaltar.',
  highlightColor: 'Color resaltado',
  highlightWord: (word: string) => `Resaltar «${word}»`,
  highlightNone: 'Este texto aún no tiene palabras.',

  // ---- Kit de marca ----
  brand: {
    tool: 'Marca',
    title: 'Kit de marca',
    lead: 'Se guarda en este navegador y sirve en todos tus diseños.',
    loading: 'Cargando tu kit…',
    colors: 'Colores',
    colorHint: 'Toca un color para ponerlo en lo elegido. Sin nada elegido, va al fondo de la página.',
    noColors: 'Aún no hay colores. Añade uno o toma los del diseño.',
    newColor: 'Color nuevo',
    addColor: 'Añadir',
    fromDocument: 'Tomar los del diseño',
    applyColor: (color: string) => `Usar ${color}`,
    removeColor: (color: string) => `Quitar ${color} del kit`,
    fonts: 'Tipografías',
    roles: { title: 'Título', subtitle: 'Subtítulo', body: 'Cuerpo' } satisfies Record<FontRole, string>,
    roleNames: { title: 'Título', subtitle: 'Subtítulo', body: 'Texto' } satisfies Record<FontRole, string>,
    roleSample: { title: 'Tu título', subtitle: 'Tu subtítulo', body: 'Escribe aquí el texto de cuerpo.' } satisfies Record<FontRole, string>,
    addText: (role: string) => `Añadir ${role.toLocaleLowerCase('es-MX')}`,
    fontFor: (role: string) => `Tipografía de ${role.toLocaleLowerCase('es-MX')}`,
    logos: 'Logos',
    noLogos: 'Sube tu logo (PNG, JPG, WebP o SVG). Queda también en tu biblioteca.',
    uploadLogo: 'Subir logo',
    insertLogo: (name: string) => `Insertar el logo ${name}`,
    removeLogo: (name: string) => `Quitar ${name} del kit`,
    logoRights: 'Usa solo logos tuyos o con permiso.',
    logosAdded: (count: number) => `${count} ${plural(count, 'logo añadido', 'logos añadidos')} al kit.`,
    apply: 'Aplicar el kit a esta página',
    applyHint: 'Pone tus tipografías según el tamaño de cada texto y cambia los colores del diseño por los tuyos. Se deshace con Ctrl + Z.',
    applied: 'Kit de marca aplicado a la página.',
  },
  palette: {
    open: 'Colores recientes, del documento y de la marca',
    document: 'Colores del documento',
    brand: 'Kit de marca',
    pick: (color: string) => `Usar ${color}`,
    none: 'Aún no hay colores en el documento.',
    recent: 'Recientes',
    eyedropper: 'Cuentagotas: toma un color de cualquier parte de la pantalla',
  },

  // ---- Barra flotante ----
  bar: {
    label: 'Acciones rápidas',
    font: 'Tipografía',
    size: 'Tamaño de letra',
    color: 'Color del texto',
    bold: 'Negrita',
    align: (current: string) => `Alineación: ${current}. Cambiar`,
    aligns: { left: 'izquierda', center: 'centro', right: 'derecha' },
    fill: 'Color de relleno',
    border: 'Borde',
    borderColor: 'Color del borde',
    lineColor: 'Color de la línea',
    editPhoto: 'Editar foto',
    crop: 'Recortar',
    removeBackground: 'Quitar fondo',
    opacity: 'Opacidad',
    opacityValue: (value: number) => `Opacidad ${value} %`,
    duplicate: 'Duplicar',
    delete: 'Eliminar',
    more: 'Más acciones',
  },

  // ---- Clic derecho ----
  asBackground: 'Usar como fondo',
  asBackgroundDone: 'La foto ahora es el fondo de la página.',
  replaceImage: 'Reemplazar imagen…',

  // ---- Cambiar formato ----
  format: {
    menu: 'Cambiar formato (copia)…',
    title: 'Cambiar de formato',
    lead: 'Se crea una copia adaptada al formato nuevo. Este diseño no cambia.',
    current: (size: string) => `Ahora: ${size}`,
    choose: 'Formato de la copia',
    create: 'Crear la copia adaptada',
    creating: 'Creando…',
    copyName: (name: string, format: string) => `${name} (${format})`,
    created: 'Copia adaptada creada. Revisa los textos por si quieres moverlos.',
    same: 'Ese es el formato actual.',
  },

  // ---- Miniaturas de medios ----
  media: {
    frames: 'Fotogramas del clip',
    wave: 'Onda del audio',
    preview: (name: string) => `Vista previa de ${name}`,
  },
};
