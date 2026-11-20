// Parejas reales de color de la interfaz. Si una pantalla estrena una combinación, se añade
// aquí y la prueba la mide en los 12 temas.
import { composite, mix } from './color';
import type { Theme } from './themes';

export const TEXT_MIN = 4.5;
export const TEXT_MIN_HIGH_CONTRAST = 7;
export const EDGE_MIN = 3;

export interface ColorPair {
  name: string;
  fg: string;
  bg: string;
  min: number;
}

/** Colores por los que pasa un degradado: su peor punto puede no estar en un extremo. */
function gradient(from: string, to: string, steps = 8): string[] {
  return Array.from({ length: steps + 1 }, (_, index) => mix(from, to, index / steps));
}

export function themePairs(theme: Theme): ColorPair[] {
  const c = theme.tokens;
  const textMin = theme.id === 'alto-contraste' ? TEXT_MIN_HIGH_CONTRAST : TEXT_MIN;
  const pairs: ColorPair[] = [];
  const add = (group: string, fg: string, backgrounds: readonly (readonly [string, string])[], min: number) => {
    for (const [where, bg] of backgrounds) pairs.push({ name: `${group} sobre ${where}`, fg, bg, min });
  };

  // Superficies donde hay texto normal. La zona de contenido lleva un resplandor encima.
  const surfaces = [
    ['fondo base', c.ground],
    ['capa elevada', c.raised],
    ['superficie', c.surface],
    ['campo', c.field],
    ['tinte suave', c.tint],
    ['tinte fuerte', c.tintStrong],
    ['resplandor sobre tinte', composite(c.glow, c.tint)],
    ['resplandor sobre base', composite(c.glow, c.ground)],
    // Degradado de la barra general y del panel del editor.
    ...gradient(c.tintStrong, c.tint).map((color, index) => [`barra general ${index}`, color] as const),
  ] as const;

  add('texto principal', c.content, surfaces, textMin);
  add('texto secundario', c.muted, surfaces, textMin);
  add('acento suave', c.soft, surfaces, textMin);
  add('acento claro', c.highlight, surfaces, textMin);
  add('texto desactivado', c.disabled, surfaces, textMin);

  // Texto sobre rellenos.
  add('texto sobre acento', c.onAccent, [['acento', c.accent]], textMin);
  add('texto sobre acento al pasar', c.onAccentHover, [['acento al pasar', c.accentHover]], textMin);
  add('texto invertido', c.onInvert, [['inversión', c.invert], ['inversión al pasar', c.invertHover]], textMin);
  add('acento invertido', c.invertAccent, [['inversión', c.invert]], textMin);

  // Riel, barra del editor y portada.
  const rail = [
    ...gradient(c.railFrom, c.railTo).map((color, index) => [`riel ${index}`, color] as const),
    ...gradient(c.railTo, c.heroEnd).map((color, index) => [`portada ${index}`, color] as const),
    ['riel al pasar', c.railHover],
  ] as const;
  add('texto sobre barras', c.onRail, rail, textMin);
  add('activo en barras', c.onRailActive, [['activo', c.railActive]], textMin);

  // Controles y foco.
  const controlled = [
    ['fondo base', c.ground],
    ['superficie', c.surface],
    ['tinte suave', c.tint],
    ['tinte fuerte', c.tintStrong],
    ['campo', c.field],
    ['resplandor sobre tinte', composite(c.glow, c.tint)],
  ] as const;
  add('borde de control', c.control, controlled, EDGE_MIN);
  add('foco', c.focus, [...controlled, ['capa elevada', c.raised]], EDGE_MIN);
  // Sobre las barras y el acento el foco cambia a su color de texto (ver global.css).
  add('foco en barras', c.onRail, rail, EDGE_MIN);
  add('foco sobre acento', c.onAccent, [['acento', c.accent]], EDGE_MIN);

  // Etapa 3: selectores del panel izquierdo y de la biblioteca.
  add('etiqueta de filtro', c.soft, [['tinte fuerte', c.tintStrong], ['tinte suave', c.tint]], textMin);
  add('estrella de favorito', c.onAccent, [['acento', c.accent]], textMin);
  add('borde de muestra', c.control, [['campo', c.field], ['tinte fuerte', c.tintStrong]], EDGE_MIN);
  add('pestaña de biblioteca', c.muted, [['fondo base', c.ground], ['tinte suave', c.tint]], textMin);
  add('aviso al soltar', c.onAccent, [['acento', c.accent]], textMin);
  add('herramienta activa', c.onRailActive, [['activo', c.railActive]], textMin);

  // Etapa 4: modo foto.
  add('insignia de la foto', c.onAccent, [['acento', c.accent]], textMin);
  add('aviso del modo foto', c.content, [['tinte fuerte', c.tintStrong]], textMin);
  add('valor de un ajuste', c.content, [['campo', c.field]], textMin);
  add('cancelar exportación', c.highlight, [['tinte fuerte', c.tintStrong]], textMin);
  add('etiqueta de ajuste', c.soft, [...gradient(c.tintStrong, c.tint).map((color, index) => [`panel ${index}`, color] as const)], textMin);
  // Asas del recorte y la perspectiva: dos tonos que contrastan entre sí, así se ven sobre cualquier foto.
  add('asa sobre la foto', c.onAccent, [['acento', c.accent]], EDGE_MIN);
  add('herramienta de foto activa', c.onRailActive, [['activo', c.railActive]], textMin);

  // Etapa 5: eliminar objetos. El aviso legal fijo y el método elegido se marcan con un borde
  // claro sobre el panel; el avance va sobre la pista; el diálogo del modelo, sobre el tinte.
  const panel = gradient(c.tintStrong, c.tint).map((color, index) => [`panel ${index}`, color] as const);
  add('aviso legal', c.soft, panel, textMin);
  add('borde del aviso legal y del método elegido', c.highlight, panel, EDGE_MIN);
  add('avance de la eliminación', c.highlight, [['pista', c.line]], EDGE_MIN);
  add('datos del modelo', c.muted, [['diálogo', c.tint]], textMin);
  add('vértice del polígono', c.onAccent, [['acento', c.accent]], EDGE_MIN);

  // Etapa 6: mejorar y ampliar. Avisos (proporción, memoria, resultado desactualizado) con borde
  // claro sobre el panel del editor y sobre el panel de la herramienta propia (tinte suave);
  // insignias «Antes» y «Después» y asa de la división sobre el acento; avance sobre la pista.
  add('aviso de la ampliación', c.soft, [...panel, ['panel de la herramienta', c.tint]], textMin);
  add('borde de aviso y opción elegida de la ampliación', c.highlight, [...panel, ['panel de la herramienta', c.tint]], EDGE_MIN);
  add('datos de la ampliación', c.muted, [...panel, ['panel de la herramienta', c.tint]], textMin);
  add('resolución final', c.content, [...panel, ['panel de la herramienta', c.tint]], textMin);
  add('insignia antes y después', c.onAccent, [['acento', c.accent]], textMin);
  add('avance de la ampliación', c.highlight, [['pista', c.line]], EDGE_MIN);
  add('herramienta con enlace en inicio', c.highlight, [['fondo base', c.ground]], textMin);

  // Etapa 7: herramientas IA. Tarjetas del apartado (borde de control sobre el fondo, que ya mide
  // «borde de control»; textos sobre el tinte suave); marca de la foto original en la expansión,
  // en dos tonos que contrastan entre sí para verse sobre cualquier imagen; avance de quitar fondo
  // y de expandir sobre la pista.
  add('borde de tarjeta de IA', c.control, [['fondo base', c.ground]], EDGE_MIN);
  add('textos de tarjeta de IA', c.muted, [['tarjeta', c.tint]], textMin);
  add('modelo de tarjeta de IA', c.soft, [['tarjeta', c.tint]], textMin);
  add('estado de tarjeta de IA', c.highlight, [['tarjeta', c.tint]], textMin);
  add('marca de la foto original', c.highlight, [['contorno', c.ground]], EDGE_MIN);
  add('avance de quitar fondo y expandir', c.highlight, [['pista', c.line]], EDGE_MIN);

  // Etapa 8: panel de páginas (sobre el tinte fuerte de la tira), presentación y exportar.
  add('contador y nombre de página en la tira', c.soft, [['tira de páginas', c.tintStrong]], textMin);
  add('borde de miniatura de página', c.control, [['tira de páginas', c.tintStrong], ['campo', c.field]], EDGE_MIN);
  add('miniatura activa y marca al arrastrar', c.content, [['tira de páginas', c.tintStrong]], EDGE_MIN);
  add('asa de página', c.content, [['asa', c.tintStrong]], textMin);
  add('número de página en la tira', c.onAccent, [['acento', c.accent]], textMin);
  add('botón añadir página', c.content, [['tira de páginas', c.tintStrong]], textMin);
  add('borde de añadir página', c.control, [['tira de páginas', c.tintStrong]], EDGE_MIN);
  add('controles de la presentación', c.content, [['barra de controles', c.tintStrong]], textMin);
  add('botón activo de la presentación', c.onAccent, [['acento', c.accent]], textMin);
  add('control desactivado de la presentación', c.disabled, [['barra de controles', c.tintStrong]], textMin);
  add('notas y tiempo del presentador', c.content, [['panel del presentador', c.tint]], textMin);
  add('etiquetas del presentador', c.soft, [['panel del presentador', c.tint]], textMin);
  add('aviso de fin de la presentación', c.content, [['aviso', c.tintStrong]], textMin);
  add('opciones y notas de exportar', c.muted, [['diálogo', c.tint]], textMin);
  add('leyendas y avisos de exportar', c.soft, [['diálogo', c.tint]], textMin);

  // Etapa 9: línea de tiempo (sobre el tinte de la tira), vista previa y biblioteca de medios.
  add('nombres y tiempos de la línea de tiempo', c.content, [['línea de tiempo', c.tint], ['regla', c.tintStrong]], textMin);
  add('marcas y apartados de la línea de tiempo', c.soft, [['línea de tiempo', c.tint], ['regla', c.tintStrong]], textMin);
  add('duración total de la línea de tiempo', c.muted, [['línea de tiempo', c.tint]], textMin);
  add('barra animada', c.onAccent, [['acento', c.accent]], textMin);
  add('barra quieta', c.content, [['tinte fuerte', c.tintStrong]], textMin);
  add('barra de audio', c.onInvert, [['inversión', c.invert]], textMin);
  add('borde de barra y asas', c.control, [['línea de tiempo', c.tint]], EDGE_MIN);
  add('cabezal y fotograma clave elegido', c.focus, [['línea de tiempo', c.tint], ['regla', c.tintStrong]], EDGE_MIN);
  add('fotograma clave', c.highlight, [['línea de tiempo', c.tint], ['barra quieta', c.tintStrong]], EDGE_MIN);
  add('entrada y salida en la barra', c.onAccent, [['acento', c.accent]], EDGE_MIN);
  add('aviso de vista previa', c.onAccent, [['acento', c.accent]], textMin);
  add('volver a editar desde la vista previa', c.onInvert, [['inversión', c.invert]], textMin);
  add('muestra de vídeo y audio', c.soft, [['tinte fuerte', c.tintStrong]], textMin);
  add('formato no disponible', c.disabled, [['diálogo', c.tint]], textMin);

  // Iconos en reposo de las barras y del buscador.
  add('iconos de barras', c.railSoft, rail, EDGE_MIN);
  // Barra de uso del almacenamiento y marcas de las reglas.
  add('indicador', c.highlight, [['pista', c.line], ['regla', c.tintStrong]], EDGE_MIN);

  // El símbolo debe distinguirse donde aparece; su extremo oscuro admite algo menos porque
  // la silueta la marca el extremo claro.
  const markGrounds = [
    ['fondo base', c.ground],
    ['barra general izquierda', c.tintStrong],
    ['barra general derecha', c.tint],
  ] as const;
  add('símbolo', c.markA, markGrounds, EDGE_MIN);
  add('sombra del símbolo', c.markB, markGrounds, 2.5);
  add('símbolo en portada', c.onRail, [['portada', c.heroEnd], ['portada media', c.railTo]], EDGE_MIN);
  // Mejora, bloque 3: en NOXARA el logo de la portada conserva el morado de la marca (global.css).
  if (theme.id === 'noxara') {
    const heroLogo = [['portada', c.heroEnd], ['portada media', c.railTo]] as const;
    add('símbolo de marca en portada', c.markA, heroLogo, EDGE_MIN);
    add('sombra del símbolo de marca en portada', c.markB, heroLogo, 2.5);
    add('STUDIO del logo en portada', c.highlight, heroLogo, EDGE_MIN);
  }
  // STUDIO del logo fuera de la portada: acento claro sobre el fondo (ya medido como texto).
  return pairs;
}
