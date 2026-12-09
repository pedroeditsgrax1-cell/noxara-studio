// Diálogo «Imprimir varias por hoja» (versión 1.2.2). Los textos viven aquí y no en i18n para que
// la función se agregue sin tocar archivos grandes.
import { useMemo, useState } from 'react';
import type { NoxaraDocument } from '../../core/document/model';
import { paperOptions, PT_PER_MM, type BackMode, type FlipEdge } from '../../core/print/imposition';
import { parsePageRange } from '../../core/document/page-range';
import { t } from '../../i18n/es-MX';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { SelectField, TextField, Toggle } from '../../ui/Field';
import { usePrintSheet } from './state';
import { exportPrintSheets, itemSize, planSheets, type PrintSheetOptions } from './print-sheet';


const COPY = {
  title: 'Imprimir varias por hoja',
  lead: 'Acomoda tus cartas, stickers, pines o etiquetas en hojas de tu impresora, con marcas para cortar.',
  paper: 'Hoja',
  pages: 'Páginas',
  pagesAll: 'Todas',
  pagesRange: 'Algunas',
  range: 'Cuáles (por ejemplo 1-3, 5)',
  copies: 'Copias de cada una',
  fill: 'Llenar la hoja',
  size: 'Tamaño de cada pieza',
  sizeReal: (w: number, h: number) => `Tamaño real (${w} × ${h} mm)`,
  sizeCustom: 'Otro ancho',
  width: 'Ancho en mm (el alto se ajusta solo)',
  margin: 'Margen arriba y a los lados (mm)',
  marginBottom: 'Margen de abajo (mm)',
  marginBottomHint: 'Más espacio abajo: muchas impresoras cortan esa orilla.',
  gap: 'Espacio entre piezas (mm)',
  bleed: 'Sangrado (mm)',
  bleedHint: 'Extiende la orilla del diseño para que no quede una raya blanca si el corte se mueve. Usa 0 si cortas con tijera.',
  marks: 'Marcas de corte',
  backs: 'Reversos (imprimir por los dos lados)',
  backNone: 'Sin reverso',
  backCommon: 'Una página es el reverso de todas',
  backPairs: 'Van de dos en dos: frente, reverso…',
  backPage: 'Página del reverso',
  flip: 'Al voltear la hoja',
  flipLong: 'Por el lado largo (lo normal)',
  flipShort: 'Por el lado corto',
  backTip:
    'Tu impresora no imprime por los dos lados sola: imprime solo las páginas impares, vuelve a meter las hojas volteadas e imprime las pares. Haz primero una prueba en hoja normal.',
  quality: 'Calidad',
  q300: 'Para imprimir (300 ppp)',
  q150: 'Borrador (150 ppp, más ligero)',
  summary: (perSheet: number, sheets: number, pieces: number) =>
    `${perSheet} por hoja · ${pieces} ${pieces === 1 ? 'pieza' : 'piezas'} · ${sheets} ${sheets === 1 ? 'hoja' : 'hojas'}`,
  noFit: 'No cabe ninguna pieza en esta hoja. Usa una pieza más chica, menos margen o una hoja más grande.',
  make: 'Descargar PDF para imprimir',
  cancel: 'Cancelar',
};

const PAPERS = paperOptions();
const mm = (pt: number) => Math.round(pt / PT_PER_MM);

function numberOr(value: string, fallback: number, min: number, max: number): number {
  const parsed = Number(value.replace(',', '.'));
  return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
}

function Preview({ doc, options }: { doc: NoxaraDocument; options: PrintSheetOptions }) {
  const { layout } = planSheets(doc, options);
  const { width, height } = layout.sheet;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="mx-auto h-56 w-auto border border-line bg-raised" role="img" aria-label="Vista de la hoja">
      {layout.cells.map((cell, index) => (
        <rect
          key={index}
          x={cell.x - layout.bleed}
          y={cell.y - layout.bleed}
          width={layout.item.width + 2 * layout.bleed}
          height={layout.item.height + 2 * layout.bleed}
          className="fill-accent/25 stroke-accent"
          strokeWidth={1}
        />
      ))}
      {layout.marks.map((line, index) => (
        <line key={index} x1={line.x1} y1={line.y1} x2={line.x2} y2={line.y2} className="stroke-content" strokeWidth={1} />
      ))}
    </svg>
  );
}

export default function PrintSheetDialog({ doc }: { doc: NoxaraDocument }) {
  const close = () => usePrintSheet.setState({ open: false });
  const total = doc.pages.length;
  const real = itemSize(doc, null);
  const [paperId, setPaperId] = useState('doc-letter');
  const [which, setWhich] = useState<'all' | 'range'>('all');
  const [range, setRange] = useState(total > 1 ? `1-${total}` : '1');
  const [copies, setCopies] = useState('1');
  const [custom, setCustom] = useState(false);
  const [widthMm, setWidthMm] = useState(String(Math.min(63, mm(real.width))));
  const [margin, setMargin] = useState('5');
  const [marginBottom, setMarginBottom] = useState('16');
  const [gap, setGap] = useState('0');
  const [bleed, setBleed] = useState('0');
  const [marks, setMarks] = useState(true);
  const [backMode, setBackMode] = useState<BackMode>('none');
  const [backPage, setBackPage] = useState(String(total));
  const [flip, setFlip] = useState<FlipEdge>('long');
  const [dpi, setDpi] = useState<150 | 300>(300);
  const [busy, setBusy] = useState(false);

  const pages = useMemo(() => {
    if (which === 'all') return doc.pages.map((_, index) => index);
    const parsed = parsePageRange(range, total);
    return parsed.ok ? parsed.pages : [];
  }, [which, range, total, doc.pages]);

  const options: PrintSheetOptions = {
    sheet: (PAPERS.find((paper) => paper.id === paperId) ?? PAPERS[0])!.size,
    pages,
    copies: Math.round(numberOr(copies, 1, 1, 999)),
    itemWidthMm: custom ? numberOr(widthMm, 63, 5, 1000) : null,
    marginMm: numberOr(margin, 5, 0, 50),
    marginBottomMm: numberOr(marginBottom, 16, 0, 80),
    gapMm: numberOr(gap, 0, 0, 50),
    bleedMm: numberOr(bleed, 0, 0, 10),
    marks,
    backMode,
    backPage: backMode === 'common' ? Math.round(numberOr(backPage, total, 1, total)) - 1 : null,
    flip,
    dpi,
  };
  const plan = planSheets(doc, options);
  const fits = plan.layout.perSheet > 0;

  const fillSheet = () => {
    const fronts = Math.max(1, options.backMode === 'pairs' ? Math.ceil(pages.length / 2) : pages.filter((page) => page !== options.backPage).length);
    setCopies(String(Math.max(1, Math.floor(plan.layout.perSheet / fronts))));
  };

  const make = async () => {
    setBusy(true);
    const ok = await exportPrintSheets(doc, options);
    setBusy(false);
    if (ok) close();
  };

  return (
    <Dialog
      title={COPY.title}
      onClose={close}
      wide
      footer={
        <>
          <Button onClick={close}>{COPY.cancel}</Button>
          <Button variant="primary" disabled={busy || !fits || plan.pieces === 0} onClick={() => void make()}>
            {COPY.make}
          </Button>
        </>
      }
    >
      <p className="text-sm text-muted">{COPY.lead}</p>
      <div className="mt-4 grid gap-6 md:grid-cols-[1fr_220px]">
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label={COPY.paper} value={paperId} onChange={(event) => setPaperId(event.target.value)}>
            {PAPERS.map((paper) => (
              <option key={paper.id} value={paper.id}>
                {(t.sizes[paper.id] ?? paper.id).replace('Documento ', '')} ({mm(paper.size.width)} × {mm(paper.size.height)} mm)
              </option>
            ))}
          </SelectField>
          <SelectField label={COPY.quality} value={String(dpi)} onChange={(event) => setDpi(event.target.value === '150' ? 150 : 300)}>
            <option value="300">{COPY.q300}</option>
            <option value="150">{COPY.q150}</option>
          </SelectField>
          {total > 1 && (
            <SelectField label={COPY.pages} value={which} onChange={(event) => setWhich(event.target.value === 'range' ? 'range' : 'all')}>
              <option value="all">{COPY.pagesAll}</option>
              <option value="range">{COPY.pagesRange}</option>
            </SelectField>
          )}
          {total > 1 && which === 'range' && <TextField label={COPY.range} value={range} onChange={(event) => setRange(event.target.value)} />}
          <div className="flex items-end gap-2">
            <TextField label={COPY.copies} inputMode="numeric" value={copies} onChange={(event) => setCopies(event.target.value)} className="flex-1" />
            <Button onClick={fillSheet} disabled={!fits}>
              {COPY.fill}
            </Button>
          </div>
          <SelectField label={COPY.size} value={custom ? 'custom' : 'real'} onChange={(event) => setCustom(event.target.value === 'custom')}>
            <option value="real">{COPY.sizeReal(mm(real.width), mm(real.height))}</option>
            <option value="custom">{COPY.sizeCustom}</option>
          </SelectField>
          {custom && <TextField label={COPY.width} inputMode="decimal" value={widthMm} onChange={(event) => setWidthMm(event.target.value)} />}
          <TextField label={COPY.margin} inputMode="decimal" value={margin} onChange={(event) => setMargin(event.target.value)} />
          <TextField label={COPY.marginBottom} hint={COPY.marginBottomHint} inputMode="decimal" value={marginBottom} onChange={(event) => setMarginBottom(event.target.value)} />
          <TextField label={COPY.gap} inputMode="decimal" value={gap} onChange={(event) => setGap(event.target.value)} />
          <TextField label={COPY.bleed} hint={COPY.bleedHint} inputMode="decimal" value={bleed} onChange={(event) => setBleed(event.target.value)} />
          <div className="sm:col-span-2">
            <Toggle label={COPY.marks} checked={marks} onChange={setMarks} />
          </div>
          <SelectField label={COPY.backs} value={backMode} onChange={(event) => setBackMode(event.target.value as BackMode)}>
            <option value="none">{COPY.backNone}</option>
            {total > 1 && <option value="common">{COPY.backCommon}</option>}
            {total > 1 && <option value="pairs">{COPY.backPairs}</option>}
          </SelectField>
          {backMode === 'common' && (
            <TextField label={COPY.backPage} inputMode="numeric" value={backPage} onChange={(event) => setBackPage(event.target.value)} />
          )}
          {backMode !== 'none' && (
            <>
              <SelectField label={COPY.flip} value={flip} onChange={(event) => setFlip(event.target.value === 'short' ? 'short' : 'long')}>
                <option value="long">{COPY.flipLong}</option>
                <option value="short">{COPY.flipShort}</option>
              </SelectField>
              <p className="text-xs text-muted sm:col-span-2">{COPY.backTip}</p>
            </>
          )}
        </div>
        <div className="flex flex-col gap-3">
          <Preview doc={doc} options={options} />
          <p className="text-center text-sm" role="status">
            {fits ? COPY.summary(plan.layout.perSheet, plan.sheets, plan.pieces) : COPY.noFit}
          </p>
        </div>
      </div>
    </Dialog>
  );
}
