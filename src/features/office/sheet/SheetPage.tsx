// Excel de NOXARA (versión 1.2.3): abre, edita y guarda archivos .xlsx reales. Se guarda solo
// mientras se trabaja, en el mismo formato de Excel, listo para descargarse.
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  Bold,
  Columns3,
  Download,
  Italic,
  Merge,
  PaintBucket,
  Plus,
  Redo2,
  Rows3,
  Sigma,
  Snowflake,
  Type,
  Underline,
  Undo2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { paths } from '../../../app/paths';
import { shownValue } from '../../../core/office/sheet/calc';
import { FormulaError } from '../../../core/office/sheet/formula';
import { address, parseAddress, type HAlign, type NumberFormat } from '../../../core/office/sheet/model';
import { rangeLabel } from '../../../core/office/sheet/ops';
import { OFFICE_SWATCHES } from '../../../core/office/paper';
import { setAppMode, useAppMode } from '../../../state/mode';
import { askConfirm } from '../../../state/dialogs';
import { toastError, toastErrorText } from '../../../state/toasts';
import { getOfficeFile, saveOfficeFile, updateOfficeFile } from '../../../storage/office';
import { LoadingState } from '../../../ui/Bits';
import { downloadBlob } from '../../../ui/download';
import { usePageTitle } from '../../../ui/hooks';
import { readXlsx, sheetToCsv, writeXlsx } from '../xlsx';
import { SheetGrid } from './SheetGrid';
import {
  activeSheet,
  addSheet,
  applyStyle,
  autoSum,
  cancelEditing,
  closeWorkbook,
  commitEditing,
  deleteSelected,
  deleteSheet,
  editText,
  insertAt,
  markSaved,
  mergeSelection,
  openWorkbook,
  redo,
  rename,
  renameSheet,
  selection,
  setActive,
  setEditingText,
  shownText,
  startEditing,
  toggleFreezeTop,
  toggleStyle,
  undo,
  useSheet,
} from './store';

const COPY = {
  back: 'Volver al inicio de Oficina',
  name: 'Nombre del archivo',
  saving: 'Guardando…',
  saved: 'Guardado',
  undo: 'Deshacer (Ctrl+Z)',
  redo: 'Rehacer (Ctrl+Y)',
  bold: 'Negrita (Ctrl+B)',
  italic: 'Cursiva (Ctrl+I)',
  underline: 'Subrayado (Ctrl+U)',
  color: 'Color de la letra',
  fill: 'Color de relleno',
  noColor: 'Sin color',
  alignLeft: 'Alinear a la izquierda',
  alignCenter: 'Centrar',
  alignRight: 'Alinear a la derecha',
  format: 'Formato de número',
  formats: { general: 'General', number: 'Número', currency: 'Moneda ($)', percent: 'Porcentaje', date: 'Fecha', text: 'Texto' } satisfies Record<NumberFormat, string>,
  sum: 'Autosuma',
  merge: 'Combinar celdas (o separarlas)',
  freeze: 'Inmovilizar las filas de arriba (o quitar)',
  rows: 'Filas',
  cols: 'Columnas',
  insertRowAbove: 'Insertar fila arriba',
  insertRowBelow: 'Insertar fila abajo',
  deleteRows: 'Borrar filas',
  insertColLeft: 'Insertar columna a la izquierda',
  insertColRight: 'Insertar columna a la derecha',
  deleteCols: 'Borrar columnas',
  download: 'Descargar .xlsx',
  csv: 'CSV',
  csvTitle: 'Descargar la hoja como CSV',
  addSheet: 'Agregar hoja',
  renameHint: 'Doble clic para cambiar el nombre',
  deleteSheet: (name: string) => `Borrar la hoja ${name}`,
  confirmDelete: (name: string) => ({ title: `¿Borrar la hoja «${name}»?`, body: 'Se borra con todo lo que tiene. Puedes deshacerlo con Ctrl+Z.', confirmLabel: 'Borrar hoja', danger: true }),
  badName: 'Ese nombre no se puede usar o ya existe.',
  missing: 'No se encontró este archivo. Puede que lo hayas borrado.',
  loading: 'Abriendo hoja de cálculo…',
  sumLabel: 'Suma',
  avgLabel: 'Promedio',
  countLabel: 'Cuenta',
  formulaBar: 'Contenido o fórmula de la celda',
  formulaHint: 'Escribe = para una fórmula. Ejemplos: =SUMA(B2:B10) · =SI(C2>100;"caro";"ok") · =BUSCARV(A2;Precios!A:B;2;FALSO)',
};

const SAVE_DELAY = 900;

function Tool({ label, onClick, active, children, disabled }: { label: string; onClick: () => void; active?: boolean; children: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" className={`office-tool${active ? ' is-active' : ''}`} aria-label={label} aria-pressed={active} onMouseDown={(event) => event.preventDefault()} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

function Swatches({ label, icon, onPick }: { label: string; icon: ReactNode; onPick: (color: string | undefined) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <Tool label={label} onClick={() => setOpen((value) => !value)} active={open}>
        {icon}
      </Tool>
      {open && (
        <div className="office-pop grid w-48 grid-cols-8 gap-1 p-2" role="dialog" aria-label={label}>
          {OFFICE_SWATCHES.map((color) => (
            <button
              key={color}
              type="button"
              className="office-swatch"
              style={{ background: color }}
              aria-label={color}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                onPick(color);
                setOpen(false);
              }}
            />
          ))}
          <label className="col-span-8 mt-1 flex items-center justify-between gap-2 text-xs text-muted">
            Otro
            <input type="color" className="h-7 w-10 cursor-pointer" onChange={(event) => onPick(event.target.value.toUpperCase())} />
          </label>
          <button type="button" className="col-span-8 mt-1 text-left text-xs text-muted hover:text-content" onClick={() => { onPick(undefined); setOpen(false); }}>
            {COPY.noColor}
          </button>
        </div>
      )}
    </div>
  );
}

function RowsCols() {
  const [open, setOpen] = useState<'row' | 'col' | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(null);
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);
  const item = (label: string, run: () => void) => (
    <button type="button" className="office-menu-item" onClick={() => { run(); setOpen(null); }}>
      {label}
    </button>
  );
  return (
    <div className="relative flex" ref={ref}>
      <Tool label={COPY.rows} onClick={() => setOpen(open === 'row' ? null : 'row')} active={open === 'row'}>
        <Rows3 size={17} aria-hidden />
      </Tool>
      <Tool label={COPY.cols} onClick={() => setOpen(open === 'col' ? null : 'col')} active={open === 'col'}>
        <Columns3 size={17} aria-hidden />
      </Tool>
      {open && (
        <div className="office-pop flex w-60 flex-col py-1" role="menu">
          {open === 'row' ? (
            <>
              {item(COPY.insertRowAbove, () => insertAt('row'))}
              {item(COPY.insertRowBelow, () => insertAt('row', true))}
              {item(COPY.deleteRows, () => deleteSelected('row'))}
            </>
          ) : (
            <>
              {item(COPY.insertColLeft, () => insertAt('col'))}
              {item(COPY.insertColRight, () => insertAt('col', true))}
              {item(COPY.deleteCols, () => deleteSelected('col'))}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Toolbar({ onDownload, onCsv }: { onDownload: () => void; onCsv: () => void }) {
  const state = useSheet();
  const sheet = activeSheet(state);
  const style = sheet?.cells[address(state.focus.row, state.focus.col)]?.style;
  const align = (value: HAlign) => applyStyle({ align: style?.align === value ? undefined : value });
  return (
    <div className="office-toolbar" role="toolbar" aria-label="Herramientas de la hoja">
      <Tool label={COPY.undo} onClick={undo} disabled={state.past.length === 0}>
        <Undo2 size={17} aria-hidden />
      </Tool>
      <Tool label={COPY.redo} onClick={redo} disabled={state.future.length === 0}>
        <Redo2 size={17} aria-hidden />
      </Tool>
      <span className="office-sep" />
      <select
        className="office-select"
        aria-label={COPY.format}
        value={style?.format ?? 'general'}
        onChange={(event) => applyStyle({ format: event.target.value === 'general' ? undefined : (event.target.value as NumberFormat) })}
      >
        {(Object.keys(COPY.formats) as NumberFormat[]).map((value) => (
          <option key={value} value={value}>
            {COPY.formats[value]}
          </option>
        ))}
      </select>
      <span className="office-sep" />
      <Tool label={COPY.bold} onClick={() => toggleStyle('bold')} active={Boolean(style?.bold)}>
        <Bold size={17} aria-hidden />
      </Tool>
      <Tool label={COPY.italic} onClick={() => toggleStyle('italic')} active={Boolean(style?.italic)}>
        <Italic size={17} aria-hidden />
      </Tool>
      <Tool label={COPY.underline} onClick={() => toggleStyle('underline')} active={Boolean(style?.underline)}>
        <Underline size={17} aria-hidden />
      </Tool>
      <Swatches label={COPY.color} icon={<Type size={17} aria-hidden />} onPick={(color) => applyStyle({ color })} />
      <Swatches label={COPY.fill} icon={<PaintBucket size={17} aria-hidden />} onPick={(fill) => applyStyle({ fill })} />
      <span className="office-sep" />
      <Tool label={COPY.alignLeft} onClick={() => align('left')} active={style?.align === 'left'}>
        <AlignLeft size={17} aria-hidden />
      </Tool>
      <Tool label={COPY.alignCenter} onClick={() => align('center')} active={style?.align === 'center'}>
        <AlignCenter size={17} aria-hidden />
      </Tool>
      <Tool label={COPY.alignRight} onClick={() => align('right')} active={style?.align === 'right'}>
        <AlignRight size={17} aria-hidden />
      </Tool>
      <Tool label={COPY.merge} onClick={mergeSelection}>
        <Merge size={17} aria-hidden />
      </Tool>
      <span className="office-sep" />
      <Tool label={COPY.sum} onClick={autoSum}>
        <Sigma size={17} aria-hidden />
      </Tool>
      <RowsCols />
      <Tool label={COPY.freeze} onClick={toggleFreezeTop} active={Boolean(sheet?.frozen)}>
        <Snowflake size={17} aria-hidden />
      </Tool>
      <span className="ml-auto" />
      <button type="button" className="office-text-button" onClick={onCsv} title={COPY.csvTitle}>
        {COPY.csv}
      </button>
      <button type="button" className="office-primary" onClick={onDownload} data-descargar-xlsx="">
        <Download size={16} aria-hidden />
        <span className="hidden sm:inline">{COPY.download}</span>
      </button>
    </div>
  );
}

function FormulaBar() {
  const state = useSheet();
  const sheet = activeSheet(state);
  const range = selection(state);
  const current = sheet?.cells[address(state.focus.row, state.focus.col)];
  const value = state.editing ? state.editing.text : editText(current);
  return (
    <div className="office-formula" data-barra-formula="">
      <span className="office-name-box" aria-label="Celda elegida">
        {rangeLabel(range)}
      </span>
      <span className="office-fx" aria-hidden>
        fx
      </span>
      <input
        className="office-formula-input"
        aria-label={COPY.formulaBar}
        title={COPY.formulaHint}
        placeholder={COPY.formulaHint}
        value={value}
        spellCheck={false}
        onFocus={() => {
          if (!useSheet.getState().editing) startEditing(undefined, true);
        }}
        onChange={(event) => {
          if (!useSheet.getState().editing) startEditing(event.target.value, true);
          else setEditingText(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            commitEditing({ rows: 1, cols: 0 });
            (document.querySelector('[data-teclado-hoja]') as HTMLElement | null)?.focus();
          } else if (event.key === 'Escape') {
            event.preventDefault();
            cancelEditing();
            (document.querySelector('[data-teclado-hoja]') as HTMLElement | null)?.focus();
          }
        }}
        onBlur={() => {
          const editing = useSheet.getState().editing;
          if (editing?.fromFormulaBar) commitEditing({ rows: 0, cols: 0 });
        }}
      />
    </div>
  );
}

function SheetTabs() {
  const workbook = useSheet((state) => state.workbook);
  const active = useSheet((state) => state.active);
  const [renaming, setRenaming] = useState<number | null>(null);
  if (!workbook) return null;
  return (
    <div className="office-tabs" role="tablist" aria-label="Hojas del libro">
      {workbook.sheets.map((sheet, index) =>
        renaming === index ? (
          <input
            key={sheet.id}
            className="office-tab is-active"
            defaultValue={sheet.name}
            // eslint-disable-next-line jsx-a11y/no-autofocus
            autoFocus
            aria-label="Nombre de la hoja"
            onBlur={(event) => {
              if (!renameSheet(index, event.target.value)) toastErrorText(COPY.badName);
              setRenaming(null);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur();
              if (event.key === 'Escape') setRenaming(null);
            }}
          />
        ) : (
          <div key={sheet.id} className={`office-tab-wrap${index === active ? ' is-active' : ''}`}>
            <button type="button" role="tab" aria-selected={index === active} className="office-tab" title={COPY.renameHint} onClick={() => setActive(index)} onDoubleClick={() => setRenaming(index)}>
              {sheet.name}
            </button>
            {workbook.sheets.length > 1 && index === active && (
              <button
                type="button"
                className="office-tab-close"
                aria-label={COPY.deleteSheet(sheet.name)}
                onClick={() =>
                  void askConfirm(COPY.confirmDelete(sheet.name)).then((ok) => {
                    if (ok) deleteSheet(index);
                  })
                }
              >
                <X size={13} aria-hidden />
              </button>
            )}
          </div>
        ),
      )}
      <button type="button" className="office-tool" aria-label={COPY.addSheet} onClick={addSheet}>
        <Plus size={16} aria-hidden />
      </button>
      <Summary />
    </div>
  );
}

/** Suma, promedio y cuenta de lo elegido (como la barra de estado de Excel). */
function Summary() {
  const state = useSheet();
  const sheet = activeSheet(state);
  const range = selection(state);
  const stats = useMemo(() => {
    if (!sheet) return null;
    const size = (range.bottom - range.top + 1) * (range.right - range.left + 1);
    if (size < 2 || size > 200_000) return null;
    let sum = 0;
    let numbers = 0;
    let count = 0;
    for (const key of Object.keys(sheet.cells)) {
      // Solo las celdas que existen y caen dentro de lo elegido.
      const at = parseAddress(key);
      if (!at || at.row < range.top || at.row > range.bottom || at.col < range.left || at.col > range.right) continue;
      const value = shownValue(sheet, key, state.results);
      if (value === null || value === '' || value instanceof FormulaError) continue;
      count += 1;
      if (typeof value === 'number') {
        sum += value;
        numbers += 1;
      }
    }
    return count > 0 ? { sum, avg: numbers ? sum / numbers : null, count } : null;
  }, [sheet, range.top, range.left, range.bottom, range.right, state.results]);
  if (!stats) return <span className="ml-auto" />;
  const format = (value: number) => value.toLocaleString('es-MX', { maximumFractionDigits: 2 });
  return (
    <p className="ml-auto flex flex-none gap-4 px-3 text-xs text-muted" aria-live="polite" data-resumen-seleccion="">
      {stats.avg !== null && (
        <>
          <span>
            {COPY.avgLabel}: <b className="text-content">{format(stats.avg)}</b>
          </span>
          <span>
            {COPY.sumLabel}: <b className="text-content">{format(stats.sum)}</b>
          </span>
        </>
      )}
      <span>
        {COPY.countLabel}: <b className="text-content">{stats.count}</b>
      </span>
    </p>
  );
}

export function SheetPage() {
  const { id = '' } = useParams();
  const fileId = useSheet((state) => state.fileId);
  const name = useSheet((state) => state.name);
  const dirty = useSheet((state) => state.dirty);
  const [status, setStatus] = useState<'loading' | 'ready' | 'missing'>('loading');
  const saving = useRef<Promise<void> | null>(null);
  usePageTitle(name || 'Hoja de cálculo');

  useEffect(() => {
    if (useAppMode.getState().mode !== 'oficina') setAppMode('oficina');
  }, []);

  useEffect(() => {
    let current = true;
    setStatus('loading');
    getOfficeFile(id)
      .then(async (file) => {
        const workbook = await readXlsx(file.bytes);
        if (!current) return;
        openWorkbook(file.id, file.name, workbook);
        setStatus('ready');
        void updateOfficeFile(file.id, (item) => ({ ...item, openedAt: Date.now() }));
      })
      .catch((error: unknown) => {
        if (!current) return;
        setStatus('missing');
        toastError(error);
      });
    return () => {
      current = false;
      void flush().finally(closeWorkbook);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  /** Guarda ya lo pendiente (al salir o antes de descargar). */
  async function flush(): Promise<void> {
    if (saving.current) await saving.current;
    const state = useSheet.getState();
    if (!state.dirty || !state.workbook || state.fileId !== id) return;
    const workbook = state.workbook;
    const job = writeXlsx(workbook, state.results)
      .then((bytes) => saveOfficeFile(id, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, state.name.trim() || undefined))
      .then(() => {
        if (useSheet.getState().workbook === workbook) markSaved();
      })
      .catch(toastError);
    saving.current = job;
    await job;
    saving.current = null;
  }

  // Guardado automático un momento después del último cambio.
  useEffect(() => {
    if (!dirty || status !== 'ready') return;
    const timer = window.setTimeout(() => void flush(), SAVE_DELAY);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, status, useSheet((state) => state.workbook), name]);

  const download = async () => {
    await flush();
    const state = useSheet.getState();
    if (!state.workbook) return;
    const bytes = await writeXlsx(state.workbook, state.results);
    downloadBlob(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${state.name.trim() || 'Libro'}.xlsx`);
  };

  const csv = () => {
    const state = useSheet.getState();
    const sheet = activeSheet(state);
    if (!sheet) return;
    const text = sheetToCsv(sheet, (key) => shownText(key, state));
    downloadBlob(new Blob([`﻿${text}`], { type: 'text/csv;charset=utf-8' }), `${state.name.trim() || 'Libro'} - ${sheet.name}.csv`);
  };

  if (status === 'missing') {
    return (
      <div className="app-main grid h-dvh place-items-center p-6 text-center">
        <div>
          <p>{COPY.missing}</p>
          <Link to={paths.home} className="mt-4 inline-block underline">
            {COPY.back}
          </Link>
        </div>
      </div>
    );
  }
  if (status === 'loading' || fileId !== id) {
    return (
      <div className="app-main grid h-dvh place-items-center">
        <LoadingState label={COPY.loading} />
      </div>
    );
  }

  return (
    <div className="office-app flex h-dvh flex-col" data-excel="">
      <header className="office-bar">
        <Link to={paths.home} className="office-tool" aria-label={COPY.back} title={COPY.back}>
          <ArrowLeft size={18} aria-hidden />
        </Link>
        <span className="office-badge office-badge-xlsx" aria-hidden>
          X
        </span>
        <input className="office-name" aria-label={COPY.name} value={name} maxLength={120} onChange={(event) => rename(event.target.value)} />
        <span className="text-xs text-muted" aria-live="polite">
          {dirty ? COPY.saving : COPY.saved}
        </span>
      </header>
      <Toolbar onDownload={() => void download()} onCsv={csv} />
      <FormulaBar />
      <SheetGrid />
      <SheetTabs />
    </div>
  );
}
