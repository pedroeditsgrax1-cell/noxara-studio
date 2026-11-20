// Plantillas para impresión y documentos. Diseños y textos originales de NOXARA STUDIO.
import { DPI_PRINT, toPixels } from '../../core/document/units';
import { DISPLAY_FONT, design, ellipse, page, rect, solid, text } from './builders';

export function neighborhoodPoster() {
  const width = toPixels(297, 'mm', DPI_PRINT);
  const height = toPixels(420, 'mm', DPI_PRINT);
  return design({
    name: 'Cartel de festival',
    kind: 'poster',
    width,
    height,
    unit: 'mm',
    dpi: DPI_PRINT,
    pages: [
      page('Página 1', solid('#1B1464'), [
        ellipse([-500, 1700, 4500, 4500], '#FF3CAC', { name: 'Círculo mayor' }),
        ellipse([900, 2500, 3000, 3000], '#FFD166', { name: 'Círculo medio' }),
        ellipse([1800, 3300, 2000, 2000], '#06D6A0', { name: 'Círculo menor' }),
        text('FESTIVAL', [260, 300, 3000, 500], {
          size: 460,
          weight: 800,
          color: '#FFFFFF',
          font: DISPLAY_FONT,
          lineHeight: 1,
          name: 'Titular 1',
        }),
        text('DEL BARRIO', [260, 800, 3000, 420], {
          size: 400,
          weight: 800,
          color: '#FFD166',
          font: DISPLAY_FONT,
          lineHeight: 1,
          name: 'Titular 2',
        }),
        text('Música, comida y talleres para toda la familia', [260, 1320, 2600, 340], {
          size: 150,
          color: '#FFFFFF',
          lineHeight: 1.2,
          name: 'Descripción',
        }),
        text('Sábado 14 · 11:00 a 20:00 h', [260, 4320, 3000, 180], {
          size: 150,
          weight: 700,
          color: '#1B1464',
          font: DISPLAY_FONT,
          name: 'Fecha',
        }),
        text('Plaza principal · Entrada libre', [260, 4530, 3000, 150], {
          size: 120,
          color: '#1B1464',
          name: 'Lugar',
        }),
      ]),
    ],
  });
}

export function quoteLetter() {
  const row = (y: number, label: string, amount: string, shaded: boolean) => [
    ...(shaded ? [rect([240, y, 2070, 170], '#EEF2F6', { name: 'Fondo de fila' })] : []),
    text(label, [300, y + 52, 1400, 90], { size: 62, color: '#1D2939', name: 'Concepto' }),
    text(amount, [1760, y + 52, 490, 90], { size: 62, color: '#1D2939', align: 'right', name: 'Importe' }),
  ];
  return design({
    name: 'Cotización',
    kind: 'document',
    width: 2550,
    height: 3300,
    unit: 'in',
    dpi: DPI_PRINT,
    pages: [
      page('Página 1', solid('#FFFFFF'), [
        rect([0, 0, 2550, 60], '#0E7490', { name: 'Banda superior' }),
        text('Cotización', [240, 260, 1100, 200], {
          size: 150,
          weight: 800,
          color: '#0E7490',
          font: DISPLAY_FONT,
          name: 'Titular',
        }),
        text('Nombre de tu negocio\nCalle y número, ciudad\nhola@tunegocio.mx', [1400, 280, 910, 260], {
          size: 56,
          color: '#475467',
          align: 'right',
          lineHeight: 1.4,
          name: 'Tus datos',
        }),
        text('Para: Nombre del cliente', [240, 700, 2070, 90], {
          size: 66,
          weight: 600,
          color: '#1D2939',
          name: 'Cliente',
        }),
        text('Fecha: día, mes y año', [240, 800, 2070, 80], { size: 56, color: '#475467', name: 'Fecha' }),
        rect([240, 1040, 2070, 150], '#0E7490', { name: 'Encabezado de tabla' }),
        text('Concepto', [300, 1082, 1400, 80], { size: 58, weight: 600, color: '#FFFFFF', name: 'Columna 1' }),
        text('Importe', [1760, 1082, 490, 80], {
          size: 58,
          weight: 600,
          color: '#FFFFFF',
          align: 'right',
          name: 'Columna 2',
        }),
        ...row(1190, 'Servicio o producto 1', '$0.00', false),
        ...row(1360, 'Servicio o producto 2', '$0.00', true),
        ...row(1530, 'Servicio o producto 3', '$0.00', false),
        rect([1400, 1760, 910, 6], '#0E7490', { name: 'Filete de total' }),
        text('Total', [1400, 1800, 400, 110], {
          size: 76,
          weight: 700,
          color: '#1D2939',
          font: DISPLAY_FONT,
          name: 'Etiqueta de total',
        }),
        text('$0.00', [1760, 1800, 490, 110], {
          size: 76,
          weight: 700,
          color: '#1D2939',
          align: 'right',
          font: DISPLAY_FONT,
          name: 'Total',
        }),
        text('Esta cotización tiene una vigencia de 15 días.', [240, 2900, 2070, 80], {
          size: 50,
          color: '#475467',
          name: 'Condiciones',
        }),
      ]),
    ],
  });
}

export function simpleResume() {
  const section = (y: number, title: string, body: string) => [
    text(title, [940, y, 1300, 90], {
      size: 72,
      weight: 700,
      color: '#3F2A56',
      font: DISPLAY_FONT,
      name: `Título: ${title}`,
    }),
    text(body, [940, y + 120, 1300, 420], { size: 52, color: '#344054', lineHeight: 1.4, name: `Texto: ${title}` }),
  ];
  return design({
    name: 'Currículum sencillo',
    kind: 'document',
    width: toPixels(210, 'mm', DPI_PRINT),
    height: toPixels(297, 'mm', DPI_PRINT),
    unit: 'mm',
    dpi: DPI_PRINT,
    pages: [
      page('Página 1', solid('#FFFFFF'), [
        rect([0, 0, 760, 3508], '#3F2A56', { name: 'Columna lateral' }),
        ellipse([180, 240, 400, 400], '#E9D8FD', { name: 'Espacio para tu foto' }),
        text('Contacto', [120, 800, 540, 90], {
          size: 66,
          weight: 700,
          color: '#FFFFFF',
          font: DISPLAY_FONT,
          name: 'Título de contacto',
        }),
        text('55 0000 0000\ntu@correo.mx\nTu ciudad', [120, 920, 540, 300], {
          size: 48,
          color: '#E9D8FD',
          lineHeight: 1.5,
          name: 'Contacto',
        }),
        text('Habilidades', [120, 1360, 540, 90], {
          size: 66,
          weight: 700,
          color: '#FFFFFF',
          font: DISPLAY_FONT,
          name: 'Título de habilidades',
        }),
        text('Atención al cliente\nTrabajo en equipo\nOrganización', [120, 1480, 540, 300], {
          size: 48,
          color: '#E9D8FD',
          lineHeight: 1.5,
          name: 'Habilidades',
        }),
        text('Tu nombre', [940, 260, 1300, 190], {
          size: 150,
          weight: 800,
          color: '#3F2A56',
          font: DISPLAY_FONT,
          name: 'Nombre',
        }),
        text('Puesto al que aspiras', [940, 470, 1300, 90], { size: 66, color: '#475467', name: 'Puesto' }),
        ...section(800, 'Perfil', 'Dos o tres líneas sobre quién eres y qué aportas a un equipo de trabajo.'),
        ...section(1400, 'Experiencia', 'Puesto · Empresa · Años\nQué hiciste y qué lograste.'),
        ...section(2000, 'Estudios', 'Carrera o curso · Institución · Año'),
      ]),
    ],
  });
}
