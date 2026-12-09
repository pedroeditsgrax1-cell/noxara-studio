// Word de NOXARA (versión 1.2.3): abre, edita y guarda documentos .docx reales en una hoja carta
// con márgenes, como Word. Se guarda solo mientras se escribe.
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  Bold,
  Download,
  Highlighter,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  Printer,
  Redo2,
  RemoveFormatting,
  SeparatorHorizontal,
  Strikethrough,
  Table,
  Type,
  Underline,
  Undo2,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { paths } from '../../../app/paths';
import { OFFICE_PAPER, OFFICE_SWATCHES } from '../../../core/office/paper';
import { setAppMode, useAppMode } from '../../../state/mode';
import { toastError } from '../../../state/toasts';
import { getOfficeFile, saveOfficeFile, updateOfficeFile } from '../../../storage/office';
import { LoadingState } from '../../../ui/Bits';
import { downloadBlob } from '../../../ui/download';
import { usePageTitle } from '../../../ui/hooks';
import { cleanHtml, docxToHtml, htmlToDocx, PAGE } from '../docx';
import { MIME } from '../files';

const COPY = {
  back: 'Volver al inicio de Oficina',
  name: 'Nombre del documento',
  saving: 'Guardando…',
  saved: 'Guardado',
  loading: 'Abriendo documento…',
  missing: 'No se encontró este documento. Puede que lo hayas borrado.',
  undo: 'Deshacer (Ctrl+Z)',
  redo: 'Rehacer (Ctrl+Y)',
  style: 'Estilo del párrafo',
  styles: { P: 'Normal', H1: 'Título 1', H2: 'Título 2', H3: 'Título 3' } as Record<string, string>,
  size: 'Tamaño de letra',
  sizes: [
    { value: '2', label: '10' },
    { value: '3', label: '12' },
    { value: '4', label: '14' },
    { value: '5', label: '18' },
    { value: '6', label: '24' },
    { value: '7', label: '36' },
  ],
  bold: 'Negrita (Ctrl+B)',
  italic: 'Cursiva (Ctrl+I)',
  underline: 'Subrayado (Ctrl+U)',
  strike: 'Tachado',
  color: 'Color de la letra',
  highlight: 'Resaltar',
  noColor: 'Sin color',
  left: 'Alinear a la izquierda',
  center: 'Centrar',
  right: 'Alinear a la derecha',
  justify: 'Justificar',
  bullets: 'Lista con viñetas',
  numbers: 'Lista numerada',
  table: 'Insertar tabla de 3 × 3',
  image: 'Insertar imagen',
  pageBreak: 'Salto de página',
  clear: 'Quitar formato',
  print: 'Imprimir o guardar como PDF',
  download: 'Descargar .docx',
  words: (count: number) => `${count.toLocaleString('es-MX')} ${count === 1 ? 'palabra' : 'palabras'}`,
  warnings: 'Algunas partes del archivo no se pudieron leer (por ejemplo, comentarios o control de cambios).',
};

const SAVE_DELAY = 1200;

function Tool({ label, onClick, active, children }: { label: string; onClick: () => void; active?: boolean; children: ReactNode }) {
  return (
    <button type="button" className={`office-tool${active ? ' is-active' : ''}`} aria-label={label} aria-pressed={active} onMouseDown={(event) => event.preventDefault()} onClick={onClick}>
      {children}
    </button>
  );
}

function ColorTool({ label, icon, onPick }: { label: string; icon: ReactNode; onPick: (color: string | null) => void }) {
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
          <button type="button" className="col-span-8 mt-1 text-left text-xs text-muted hover:text-content" onMouseDown={(event) => event.preventDefault()} onClick={() => { onPick(null); setOpen(false); }}>
            {COPY.noColor}
          </button>
        </div>
      )}
    </div>
  );
}

/** Ejecuta un comando de edición sobre el texto elegido. */
function exec(command: string, value?: string): void {
  document.execCommand('styleWithCSS', false, command === 'hiliteColor' || command === 'foreColor' ? 'true' : 'false');
  document.execCommand(command, false, value);
}

function wordCount(text: string): number {
  return (text.trim().match(/\S+/g) ?? []).length;
}

export function DocPage() {
  const { id = '' } = useParams();
  const editor = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'missing'>('loading');
  const [name, setName] = useState('');
  const [dirty, setDirty] = useState(false);
  const [words, setWords] = useState(0);
  const [block, setBlock] = useState('P');
  const [marks, setMarks] = useState<Record<string, boolean>>({});
  const imageInput = useRef<HTMLInputElement>(null);
  const version = useRef(0);
  const saving = useRef<Promise<void> | null>(null);
  const nameRef = useRef('');
  usePageTitle(name || 'Documento');

  useEffect(() => {
    if (useAppMode.getState().mode !== 'oficina') setAppMode('oficina');
  }, []);

  const flush = useCallback(async () => {
    if (saving.current) await saving.current;
    const element = editor.current;
    if (!element || version.current === 0) return;
    const saved = version.current;
    const job = htmlToDocx(element.innerHTML)
      .then((bytes) => saveOfficeFile(id, bytes, nameRef.current.trim() || undefined))
      .then(() => {
        if (version.current === saved) {
          version.current = 0;
          setDirty(false);
        }
      })
      .catch(toastError);
    saving.current = job;
    await job;
    saving.current = null;
  }, [id]);

  useEffect(() => {
    let current = true;
    setStatus('loading');
    getOfficeFile(id)
      .then(async (file) => {
        const { html, warnings } = await docxToHtml(file.bytes);
        if (!current) return;
        setName(file.name);
        nameRef.current = file.name;
        setStatus('ready');
        requestAnimationFrame(() => {
          if (!editor.current) return;
          editor.current.innerHTML = cleanHtml(html);
          // Enter crea párrafos (como Word), no cajas sueltas.
          document.execCommand('defaultParagraphSeparator', false, 'p');
          setWords(wordCount(editor.current.innerText));
          editor.current.focus();
        });
        if (warnings.length > 0) console.info(COPY.warnings, warnings);
        void updateOfficeFile(file.id, (item) => ({ ...item, openedAt: Date.now() }));
      })
      .catch((error: unknown) => {
        if (!current) return;
        setStatus('missing');
        toastError(error);
      });
    return () => {
      current = false;
      void flush();
    };
  }, [id, flush]);

  // Guardado automático un momento después de dejar de escribir.
  useEffect(() => {
    if (!dirty) return;
    const timer = window.setTimeout(() => void flush(), SAVE_DELAY);
    return () => window.clearTimeout(timer);
  }, [dirty, words, name, flush]);

  const changed = () => {
    version.current += 1;
    setDirty(true);
    if (editor.current) setWords(wordCount(editor.current.innerText));
  };

  const run = (command: string, value?: string) => {
    editor.current?.focus();
    exec(command, value);
    changed();
    readMarks();
  };

  const readMarks = () => {
    setMarks({
      bold: document.queryCommandState('bold'),
      italic: document.queryCommandState('italic'),
      underline: document.queryCommandState('underline'),
      strike: document.queryCommandState('strikeThrough'),
      left: document.queryCommandState('justifyLeft'),
      center: document.queryCommandState('justifyCenter'),
      right: document.queryCommandState('justifyRight'),
      justify: document.queryCommandState('justifyFull'),
      ul: document.queryCommandState('insertUnorderedList'),
      ol: document.queryCommandState('insertOrderedList'),
    });
    const value = String(document.queryCommandValue('formatBlock') || 'p').toUpperCase().replace(/[<>]/g, '');
    setBlock(['H1', 'H2', 'H3'].includes(value) ? value : 'P');
  };

  useEffect(() => {
    const onSelection = () => {
      if (editor.current && document.activeElement === editor.current) readMarks();
    };
    document.addEventListener('selectionchange', onSelection);
    return () => document.removeEventListener('selectionchange', onSelection);
  }, []);

  const insertImage = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const maxWidth = Math.round(((PAGE.widthMm - PAGE.marginMm * 2) / 25.4) * 96);
        const scale = Math.min(1, maxWidth / image.naturalWidth);
        run('insertHTML', `<img src="${reader.result as string}" width="${Math.round(image.naturalWidth * scale)}" height="${Math.round(image.naturalHeight * scale)}" alt="">`);
      };
      image.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  };

  const download = async () => {
    await flush();
    if (!editor.current) return;
    const bytes = await htmlToDocx(editor.current.innerHTML);
    downloadBlob(new Blob([bytes], { type: MIME.docx }), `${name.trim() || 'Documento'}.docx`);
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

  const pageStyle = {
    '--doc-paper': OFFICE_PAPER.paper,
    '--doc-ink': OFFICE_PAPER.ink,
    width: `${PAGE.widthMm}mm`,
    minHeight: `${PAGE.heightMm}mm`,
    padding: `${PAGE.marginMm}mm`,
  } as CSSProperties;

  return (
    <div className="office-app flex h-dvh flex-col" data-word="">
      <header className="office-bar">
        <Link to={paths.home} className="office-tool" aria-label={COPY.back} title={COPY.back}>
          <ArrowLeft size={18} aria-hidden />
        </Link>
        <span className="office-badge" aria-hidden>
          W
        </span>
        <input
          className="office-name"
          aria-label={COPY.name}
          value={name}
          maxLength={120}
          onChange={(event) => {
            setName(event.target.value);
            nameRef.current = event.target.value;
            changed();
          }}
        />
        <span className="text-xs text-muted" aria-live="polite">
          {status === 'ready' ? (dirty ? COPY.saving : COPY.saved) : ''}
        </span>
      </header>
      <div className="office-toolbar" role="toolbar" aria-label="Herramientas del documento">
        <Tool label={COPY.undo} onClick={() => run('undo')}>
          <Undo2 size={17} aria-hidden />
        </Tool>
        <Tool label={COPY.redo} onClick={() => run('redo')}>
          <Redo2 size={17} aria-hidden />
        </Tool>
        <span className="office-sep" />
        <select className="office-select" aria-label={COPY.style} value={block} onChange={(event) => run('formatBlock', `<${event.target.value.toLowerCase()}>`)}>
          {Object.entries(COPY.styles).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select className="office-select" aria-label={COPY.size} defaultValue="" onChange={(event) => { if (event.target.value) run('fontSize', event.target.value); event.target.value = ''; }}>
          <option value="" disabled>
            {COPY.size}
          </option>
          {COPY.sizes.map((size) => (
            <option key={size.value} value={size.value}>
              {size.label}
            </option>
          ))}
        </select>
        <span className="office-sep" />
        <Tool label={COPY.bold} onClick={() => run('bold')} active={marks.bold}>
          <Bold size={17} aria-hidden />
        </Tool>
        <Tool label={COPY.italic} onClick={() => run('italic')} active={marks.italic}>
          <Italic size={17} aria-hidden />
        </Tool>
        <Tool label={COPY.underline} onClick={() => run('underline')} active={marks.underline}>
          <Underline size={17} aria-hidden />
        </Tool>
        <Tool label={COPY.strike} onClick={() => run('strikeThrough')} active={marks.strike}>
          <Strikethrough size={17} aria-hidden />
        </Tool>
        <ColorTool label={COPY.color} icon={<Type size={17} aria-hidden />} onPick={(color) => run('foreColor', color ?? OFFICE_PAPER.ink)} />
        <ColorTool label={COPY.highlight} icon={<Highlighter size={17} aria-hidden />} onPick={(color) => run('hiliteColor', color ?? 'transparent')} />
        <span className="office-sep" />
        <Tool label={COPY.left} onClick={() => run('justifyLeft')} active={marks.left}>
          <AlignLeft size={17} aria-hidden />
        </Tool>
        <Tool label={COPY.center} onClick={() => run('justifyCenter')} active={marks.center}>
          <AlignCenter size={17} aria-hidden />
        </Tool>
        <Tool label={COPY.right} onClick={() => run('justifyRight')} active={marks.right}>
          <AlignRight size={17} aria-hidden />
        </Tool>
        <Tool label={COPY.justify} onClick={() => run('justifyFull')} active={marks.justify}>
          <AlignJustify size={17} aria-hidden />
        </Tool>
        <span className="office-sep" />
        <Tool label={COPY.bullets} onClick={() => run('insertUnorderedList')} active={marks.ul}>
          <List size={17} aria-hidden />
        </Tool>
        <Tool label={COPY.numbers} onClick={() => run('insertOrderedList')} active={marks.ol}>
          <ListOrdered size={17} aria-hidden />
        </Tool>
        <Tool label={COPY.table} onClick={() => run('insertHTML', `<table class="doc-table"><tbody>${'<tr>' + '<td><br></td>'.repeat(3) + '</tr>'}${'<tr>' + '<td><br></td>'.repeat(3) + '</tr>'}${'<tr>' + '<td><br></td>'.repeat(3) + '</tr>'}</tbody></table><p><br></p>`)}>
          <Table size={17} aria-hidden />
        </Tool>
        <Tool label={COPY.image} onClick={() => imageInput.current?.click()}>
          <ImagePlus size={17} aria-hidden />
        </Tool>
        <Tool label={COPY.pageBreak} onClick={() => run('insertHTML', '<div data-salto="" class="doc-break" contenteditable="false"></div><p><br></p>')}>
          <SeparatorHorizontal size={17} aria-hidden />
        </Tool>
        <Tool label={COPY.clear} onClick={() => run('removeFormat')}>
          <RemoveFormatting size={17} aria-hidden />
        </Tool>
        <span className="ml-auto" />
        <button type="button" className="office-text-button inline-flex items-center gap-1.5" onClick={() => window.print()} title={COPY.print}>
          <Printer size={15} aria-hidden />
          <span className="hidden md:inline">PDF</span>
        </button>
        <button type="button" className="office-primary" onClick={() => void download()} data-descargar-docx="">
          <Download size={16} aria-hidden />
          <span className="hidden sm:inline">{COPY.download}</span>
        </button>
        <input
          ref={imageInput}
          type="file"
          accept="image/png,image/jpeg,image/gif"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) insertImage(file);
          }}
        />
      </div>
      <div className="doc-desk">
        {status === 'loading' && <LoadingState label={COPY.loading} />}
        <div
          ref={editor}
          className="doc-page"
          style={{ ...pageStyle, display: status === 'ready' ? undefined : 'none' }}
          contentEditable
          suppressContentEditableWarning
          spellCheck
          lang="es-MX"
          role="textbox"
          aria-multiline
          aria-label="Texto del documento"
          onInput={changed}
          onKeyUp={readMarks}
          onMouseUp={readMarks}
          onPaste={(event) => {
            const html = event.clipboardData.getData('text/html');
            if (!html) return;
            event.preventDefault();
            exec('insertHTML', cleanHtml(html));
            changed();
          }}
          data-documento=""
        />
      </div>
      <footer className="office-tabs justify-end">
        <span className="px-3 text-xs text-muted" aria-live="polite" data-palabras="">
          {COPY.words(words)}
        </span>
      </footer>
    </div>
  );
}
