// Tablas y gráficas (versión 1.2.2, etapa 3): se escriben o se pegan los datos (de Excel o Sheets
// se pegan tal cual) y se insertan como rectángulos, textos y un dibujo vectorial, agrupados.
// Después se editan como cualquier objeto: cambiar un texto, un color o el tamaño.
import { useMemo, useState } from 'react';
import { buildChart, CHART_KINDS, type ChartKind } from '../../core/data/chart';
import { DATA_HEADER_TEXT, DATA_INK, DATA_PALETTES, type DataInk, type DataPalette } from '../../core/data/palettes';
import { parseRows, parseSeries } from '../../core/data/parse';
import { buildTable } from '../../core/data/table';
import { groupObjects } from '../../core/document/groups';
import { renderObjectSvg, svgDataUrl } from '../../core/preview/svg';
import { BODY_FONT } from '../templates/builders';
import { insertBuiltGroup } from '../../state/editor/actions';
import { useEditor } from '../../state/editor/store';
import { toastSuccess } from '../../state/toasts';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { SelectField, Toggle } from '../../ui/Field';
import { useDataDialog, type DataMode } from './state';

const COPY = {
  title: { tabla: 'Tabla', grafica: 'Gráfica' } satisfies Record<DataMode, string>,
  lead: {
    tabla: 'Escribe una fila por renglón y separa las celdas con coma o punto y coma. También puedes pegar celdas copiadas de Excel o Google Sheets.',
    grafica: 'Escribe un renglón por dato: el nombre y su número (por ejemplo «Pines; 120»). También puedes pegar dos columnas de Excel o Google Sheets.',
  } satisfies Record<DataMode, string>,
  data: 'Datos',
  kind: 'Tipo de gráfica',
  kinds: { columnas: 'Columnas', barras: 'Barras', pastel: 'Pastel', dona: 'Dona', lineas: 'Líneas' } satisfies Record<ChartKind, string>,
  palette: 'Colores',
  palettes: { vivos: 'Vivos', imperial: 'Pin Imperial (azul y dorado)', pastel: 'Pastel', grises: 'Grises' } satisfies Record<DataPalette, string>,
  ink: 'Fondo del diseño',
  inks: { claro: 'Claro (letras oscuras)', oscuro: 'Oscuro (letras claras)' } satisfies Record<DataInk, string>,
  header: 'La primera fila es el encabezado',
  stripes: 'Filas de color alterno',
  values: 'Mostrar los números',
  preview: 'Vista previa',
  empty: { tabla: 'Escribe al menos una fila.', grafica: 'Escribe al menos un dato con número.' } satisfies Record<DataMode, string>,
  insert: 'Poner en el diseño',
  cancel: 'Cancelar',
  done: { tabla: 'Tabla agregada. Doble clic en un texto para cambiarlo.', grafica: 'Gráfica agregada. Es un grupo: puedes cambiarle el tamaño o desagruparla.' } satisfies Record<DataMode, string>,
  name: { tabla: 'Tabla', grafica: 'Gráfica' } satisfies Record<DataMode, string>,
};

const SAMPLE: Record<DataMode, string> = {
  tabla: 'Producto; Medida; Precio\nPin; 44 mm; $25\nPhotocard; 55 × 85 mm; $15\nSobresito; 52 × 75 mm; $10',
  grafica: 'Pines; 120\nPhotocards; 80\nSobresitos; 45\nStickers; 60',
};

export default function DataDialog() {
  const mode = useDataDialog((state) => state.mode) ?? 'tabla';
  const doc = useEditor((state) => state.doc);
  const close = () => useDataDialog.setState({ mode: null });
  const [source, setSource] = useState(SAMPLE[mode]);
  const [kind, setKind] = useState<ChartKind>('columnas');
  const [palette, setPalette] = useState<DataPalette>('vivos');
  const [ink, setInk] = useState<DataInk>('claro');
  const [header, setHeader] = useState(true);
  const [stripes, setStripes] = useState(true);
  const [values, setValues] = useState(true);

  const built = useMemo(() => {
    if (!doc) return null;
    const colors = DATA_INK[ink];
    const accent = DATA_PALETTES[palette];
    if (mode === 'tabla') {
      const rows = parseRows(source);
      if (rows.length === 0) return null;
      const width = Math.round(doc.width * 0.7);
      const height = Math.round(Math.min(doc.height * 0.7, rows.length * width * 0.075));
      const objects = buildTable(rows, width, height, {
        font: BODY_FONT,
        text: colors.text,
        header: header ? { fill: accent[0], text: DATA_HEADER_TEXT[palette] } : null,
        stripe: stripes ? colors.stripe : null,
        fill: colors.cell,
        border: colors.border,
      });
      return { objects, width, height };
    }
    const points = parseSeries(source);
    if (points.length === 0) return null;
    const width = Math.round(doc.width * 0.6);
    const height = Math.round(Math.min(doc.height * 0.6, width * 0.62));
    const objects = buildChart(kind, points, width, height, { font: BODY_FONT, text: colors.text, axis: colors.axis, gap: colors.gap, palette: accent, showValues: values });
    return { objects, width, height };
  }, [doc, mode, source, kind, palette, ink, header, stripes, values]);

  const preview = useMemo(() => {
    const group = built ? groupObjects(built.objects, COPY.name[mode]) : null;
    return group ? svgDataUrl(renderObjectSvg(group, 320)) : null;
  }, [built, mode]);

  const insert = () => {
    if (!built) return;
    insertBuiltGroup(built.objects, COPY.name[mode], built.width, built.height);
    toastSuccess(COPY.done[mode]);
    close();
  };

  return (
    <Dialog
      title={COPY.title[mode]}
      onClose={close}
      wide
      footer={
        <>
          <Button onClick={close}>{COPY.cancel}</Button>
          <Button variant="primary" disabled={!built} onClick={insert} data-insertar-datos="">
            {COPY.insert}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 text-sm md:grid-cols-[1fr_17rem]">
        <div className="grid content-start gap-3">
          <p className="text-muted">{COPY.lead[mode]}</p>
          <label className="grid gap-1.5 text-xs font-medium text-muted">
            {COPY.data}
            <textarea
              className="min-h-36 w-full border border-control bg-field p-2 font-mono text-sm text-content"
              value={source}
              spellCheck={false}
              data-autofocus=""
              onChange={(event) => setSource(event.target.value)}
              data-datos=""
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            {mode === 'grafica' && (
              <SelectField label={COPY.kind} value={kind} onChange={(event) => setKind(event.target.value as ChartKind)} data-tipo-grafica="">
                {CHART_KINDS.map((value) => (
                  <option key={value} value={value}>
                    {COPY.kinds[value]}
                  </option>
                ))}
              </SelectField>
            )}
            <SelectField label={COPY.palette} value={palette} onChange={(event) => setPalette(event.target.value as DataPalette)}>
              {(Object.keys(DATA_PALETTES) as DataPalette[]).map((value) => (
                <option key={value} value={value}>
                  {COPY.palettes[value]}
                </option>
              ))}
            </SelectField>
            <SelectField label={COPY.ink} value={ink} onChange={(event) => setInk(event.target.value as DataInk)}>
              {(Object.keys(DATA_INK) as DataInk[]).map((value) => (
                <option key={value} value={value}>
                  {COPY.inks[value]}
                </option>
              ))}
            </SelectField>
          </div>
          {mode === 'tabla' ? (
            <>
              <Toggle label={COPY.header} checked={header} onChange={setHeader} />
              <Toggle label={COPY.stripes} checked={stripes} onChange={setStripes} />
            </>
          ) : (
            kind !== 'pastel' && kind !== 'dona' && <Toggle label={COPY.values} checked={values} onChange={setValues} />
          )}
        </div>
        <div className="grid content-start gap-2">
          <p className="text-xs font-semibold">{COPY.preview}</p>
          <div className="grid aspect-square place-items-center border border-line bg-raised p-2">
            {preview ? <img src={preview} alt={COPY.preview} className="size-full object-contain" /> : <p className="p-4 text-center text-muted">{COPY.empty[mode]}</p>}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
