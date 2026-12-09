// Catálogo de plantillas. Cada una es una función que construye un documento nuevo. Mejora, bloque 5:
// cada plantilla tiene su categoría de redes (filtro de la pantalla Plantillas).
import { cartita } from './designs-cartitas';
import type { DesignKind, NoxaraDocument } from '../../core/document/model';
import { renderThumbnail } from '../../core/preview/svg';
import type { TemplateCategory } from '../../i18n/redes.es-MX';
import { commercialDeck, channelCover, tutorialThumbnail } from './designs-video';
import { neighborhoodPoster, quoteLetter, simpleResume } from './designs-print';
import {
  buttonPin,
  buttonPin44,
  cardPack,
  keychain,
  priceTag,
  roundSticker,
  sheetCards,
  sheetCartitas,
  sheetEnvelopes,
  sheetPhotocards,
  sheetPins54,
  sheetPins70,
  sheetStickers,
  smallFlyer,
  squareSticker,
  tradingCard,
} from './designs-negocio';
import { robloxBadge, robloxGamePass, robloxIcon, robloxPants, robloxPromoVertical, robloxPromoWide, robloxShirt, robloxThumbnail, robloxTShirt, robloxUiKit } from './designs-roblox';
import { dailyQuote, productLaunch, seasonOffer, weeklyPoll } from './designs-social';
import {
  postProduct,
  postReview,
  postStat,
  postSteps,
  squareBeforeAfter,
  squareLive,
  squareMenu,
  squareTip,
  squareWelcome,
  storyCountdown,
  storyNewPost,
  storyQuestion,
  storySchedule,
  storyThisOrThat,
} from './designs-redes-a';
import { adApp, adFlash, adService, adShipping, carouselCatalog, carouselGuide, carouselMyths, carouselStory, coverReaction, coverRecipe, coverVersus, coverVlog } from './designs-redes-b';
import { quoteBlock, quoteHandwritten, quoteMinimal, quoteRetro, videoIntro, videoOffer, videoQuestion, videoQuote, videoTips } from './designs-redes-c';

export interface TemplateEntry {
  id: string;
  name: string;
  kind: DesignKind;
  category: TemplateCategory;
  width: number;
  height: number;
  pages: number;
  /** Lleva objetos con animación (videos con texto animado). */
  animated: boolean;
  /** Palabras extra para el buscador. */
  keywords: string;
  build: () => NoxaraDocument;
}

function entry(id: string, category: TemplateCategory, keywords: string, build: () => NoxaraDocument): TemplateEntry {
  const sample = build();
  const animated = sample.pages.some((page) => page.objects.some((object) => object.animation));
  return { id, name: sample.name, kind: sample.kind, category, width: sample.width, height: sample.height, pages: sample.pages.length, animated, keywords, build };
}

export const TEMPLATES: readonly TemplateEntry[] = [
  // Mejora, bloque 5: plantillas propias para redes.
  entry('cuad-bienvenida', 'cuadrada', 'negocio nuevo apertura saludo geométrico', squareWelcome),
  entry('vert-producto', 'vertical', 'producto tienda precio descuento foto', postProduct),
  entry('hist-pregunta', 'historia', 'preguntas caja comunidad', storyQuestion),
  entry('car-guia', 'carrusel', 'guía pasos tutorial semana planear', carouselGuide),
  entry('vid-oferta', 'video-texto', 'descuento animado promoción reel', videoOffer),
  entry('cuad-menu', 'cuadrada', 'restaurante comida platillo precios cocina', squareMenu),
  entry('cuad-consejo', 'cuadrada', 'tip consejo número educativo', squareTip),
  entry('cuad-evento', 'cuadrada', 'transmisión directo charla fecha', squareLive),
  entry('cuad-antes-despues', 'cuadrada', 'comparar cambio remodelación fotos', squareBeforeAfter),
  entry('vert-testimonio', 'vertical', 'opinión reseña cliente estrellas', postReview),
  entry('vert-lista', 'vertical', 'pasos lista numerada consejos', postSteps),
  entry('vert-dato', 'vertical', 'estadística porcentaje cifra dato', postStat),
  entry('hist-cuenta', 'historia', 'cuenta regresiva apertura lanzamiento fecha', storyCountdown),
  entry('hist-nuevo-post', 'historia', 'nueva publicación compartir foto', storyNewPost),
  entry('hist-encuesta', 'historia', 'encuesta votar esto o aquello opciones', storyThisOrThat),
  entry('hist-horario', 'historia', 'horario abierto días tienda', storySchedule),
  entry('car-mitos', 'carrusel', 'mitos realidades educativo vender', carouselMyths),
  entry('car-catalogo', 'carrusel', 'catálogo productos colección precios', carouselCatalog),
  entry('car-historia', 'carrusel', 'historia marca años línea del tiempo', carouselStory),
  entry('port-reaccion', 'portada-video', 'miniatura youtube sorpresa reacción', coverReaction),
  entry('port-versus', 'portada-video', 'miniatura comparación versus', coverVersus),
  entry('port-receta', 'portada-video', 'miniatura cocina receta', coverRecipe),
  entry('port-vlog', 'portada-video', 'miniatura vlog día', coverVlog),
  entry('anu-relampago', 'anuncio', 'oferta descuento rebaja venta', adFlash),
  entry('anu-app', 'anuncio', 'aplicación descarga teléfono', adApp),
  entry('anu-servicio', 'anuncio', 'servicio profesional contabilidad negocio', adService),
  entry('anu-envio', 'anuncio', 'envío gratis tienda en línea', adShipping),
  entry('frase-minimal', 'frase', 'cita calma minimalista', quoteMinimal),
  entry('frase-manuscrita', 'frase', 'cita manuscrita bonito', quoteHandwritten),
  entry('frase-bloque', 'frase', 'cita motivación palabra resaltada', quoteBlock),
  entry('frase-retro', 'frase', 'cita retro hecho a mano', quoteRetro),
  entry('vid-intro', 'video-texto', 'intro marca logo animado reel', videoIntro),
  entry('vid-consejos', 'video-texto', 'consejos tips animado reel', videoTips),
  entry('vid-pregunta', 'video-texto', 'pregunta público animado reel', videoQuestion),
  entry('vid-cita', 'video-texto', 'cita frase animada reel', videoQuote),
  // Las plantillas de las etapas anteriores.
  entry('lanzamiento', 'anuncio', 'producto novedad anuncio tienda', productLaunch),
  entry('frase', 'frase', 'cita inspiración mensaje', dailyQuote),
  entry('oferta', 'historia', 'descuento venta promoción rebajas', seasonOffer),
  entry('pregunta', 'historia', 'encuesta comunidad votación', weeklyPoll),
  entry('tutorial', 'portada-video', 'youtube curso clase video', tutorialThumbnail),
  entry('canal', 'portada-video', 'youtube banner fondo video', channelCover),
  entry('propuesta', 'presentacion', 'negocio ventas diapositivas cliente', commercialDeck),
  entry('festival', 'impresos', 'evento música concierto feria', neighborhoodPoster),
  entry('cotizacion', 'impresos', 'factura presupuesto carta negocio', quoteLetter),
  entry('curriculum', 'impresos', 'cv empleo trabajo hoja de vida a4', simpleResume),
  // Versión 1.2.2: para negocios que imprimen y venden. Primero las hojas carta completas.
  // Versión 1.2.5: cartitas coleccionables de Pin Imperial (52 × 75 mm).
  entry('cartita', 'negocio', 'cartita carta coleccionable 52 75 rareza común rara épica legendaria reverso pin imperial colección', cartita),
  entry('hoja-cartitas', 'negocio', 'hoja carta 9 cartitas coleccionables 52 75 imprimir', sheetCartitas),
  entry('hoja-pines-54', 'negocio', 'hoja carta pines botones chapas 54 mm 12 imprimir', sheetPins54),
  entry('hoja-pines-70', 'negocio', 'hoja carta pines botones chapas 58 mm 70 mm imprimir', sheetPins70),
  entry('hoja-photocards', 'negocio', 'hoja carta photocards fotocartas kpop anime 55 85 imprimir', sheetPhotocards),
  entry('hoja-sobresitos', 'negocio', 'hoja carta sobres sobresitos 52 75 imprimir', sheetEnvelopes),
  entry('hoja-cartas', 'negocio', 'hoja carta 8 cartas coleccionables tcg 63 88 imprimir', sheetCards),
  entry('hoja-stickers', 'negocio', 'hoja carta stickers calcomanías redondos 5 cm imprimir', sheetStickers),
  entry('carta-tcg', 'negocio', 'carta coleccionable tcg juego anime tipo rareza lote reverso', tradingCard),
  entry('sticker-redondo', 'negocio', 'sticker calcomanía etiqueta círculo vinil', roundSticker),
  entry('sticker-cuadrado', 'negocio', 'sticker calcomanía cuadrado vinil', squareSticker),
  entry('pin-44', 'negocio', 'pin botón chapa button 44 mm papel 54 mm', buttonPin44),
  entry('pin-58', 'negocio', 'pin botón chapa button 58 mm', buttonPin),
  entry('llavero', 'negocio', 'llavero acrílico recuerdo', keychain),
  entry('etiqueta-precio', 'negocio', 'etiqueta precio producto tienda lote', priceTag),
  entry('volante-media-carta', 'negocio', 'volante flyer publicidad media carta', smallFlyer),
  entry('sobre-cartas', 'negocio', 'sobre bolsita cartas booster sorpresa', cardPack),
  // Versión 1.2.2, etapa 3: Roblox.
  entry('roblox-icono', 'roblox', 'roblox icono juego icon 512', robloxIcon),
  entry('roblox-miniatura', 'roblox', 'roblox miniatura thumbnail juego 1920', robloxThumbnail),
  entry('roblox-insignia', 'roblox', 'roblox insignia badge logro círculo', robloxBadge),
  entry('roblox-pase', 'roblox', 'roblox pase game pass vip círculo', robloxGamePass),
  entry('roblox-playera', 'roblox', 'roblox playera t-shirt camiseta', robloxTShirt),
  entry('roblox-camisa', 'roblox', 'roblox camisa shirt ropa clásica plantilla 585', robloxShirt),
  entry('roblox-pantalon', 'roblox', 'roblox pantalón pants ropa clásica plantilla 585', robloxPants),
  entry('roblox-video-vertical', 'roblox', 'roblox video promocional tiktok reels shorts vertical anuncio', robloxPromoVertical),
  entry('roblox-video-youtube', 'roblox', 'roblox video promocional youtube horizontal tráiler anuncio', robloxPromoWide),
  entry('roblox-interfaz', 'roblox', 'roblox interfaz ui botones barra vida inventario moneda kit', robloxUiKit),
];

const thumbnails = new Map<string, string>();

/** Miniatura calculada una sola vez por plantilla. */
export function templateThumbnail(template: TemplateEntry): string {
  let svg = thumbnails.get(template.id);
  if (svg === undefined) {
    svg = renderThumbnail(template.build());
    thumbnails.set(template.id, svg);
  }
  return svg;
}
