// Tabla de atajos, sin DOM ni estado: se puede probar por separado.

export type ShortcutAction =
  | { type: 'delete' }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'copy' }
  | { type: 'cut' }
  | { type: 'paste' }
  | { type: 'duplicate' }
  | { type: 'group' }
  | { type: 'ungroup' }
  | { type: 'fit' }
  | { type: 'zoom-100' }
  | { type: 'nudge'; dx: number; dy: number }
  /** Etapa 8: ir a la página anterior (-1) o siguiente (1). */
  | { type: 'page'; delta: number }
  | { type: 'add-page' }
  /** Mejora, bloque 1 (menú del clic derecho): seleccionar todo, orden de capas, bloquear y abrir el menú. */
  | { type: 'select-all' }
  | { type: 'layer'; move: 'forward' | 'backward' | 'front' | 'back' }
  | { type: 'lock' }
  | { type: 'context-menu' }
  /** Versión 1.2.2: copiar y pegar estilo (Ctrl+Alt+C y Ctrl+Alt+V, como en otros editores). */
  | { type: 'print' }
  | { type: 'copy-style' }
  | { type: 'paste-style' };

export interface KeyInput {
  key: string;
  /** Tecla física: los corchetes cambian de sitio según el teclado. */
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

/**
 * Atajos tal como se muestran en el menú del clic derecho y en la ayuda. Los corchetes se
 * buscan por la tecla física (en un teclado español están a la derecha de la P).
 */
export const SHORTCUT_LABELS = {
  copy: 'Ctrl+C',
  cut: 'Ctrl+X',
  paste: 'Ctrl+V',
  duplicate: 'Ctrl+D',
  delete: 'Supr',
  group: 'Ctrl+G',
  ungroup: 'Ctrl+Mayús+G',
  forward: 'Ctrl+]',
  backward: 'Ctrl+[',
  front: 'Ctrl+Mayús+]',
  back: 'Ctrl+Mayús+[',
  lock: 'Ctrl+Mayús+L',
  selectAll: 'Ctrl+A',
  undo: 'Ctrl+Z',
  redo: 'Ctrl+Y',
  fit: 'Ctrl+0',
  zoom100: 'Ctrl+1',
  addPage: 'Ctrl+Intro',
  menu: 'Mayús+F10',
  print: 'Ctrl+P',
  copyStyle: 'Ctrl+Alt+C',
  pasteStyle: 'Ctrl+Alt+V',
} as const;

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const NUDGE_FAST = 10;

function commandShortcut(key: string, shift: boolean): ShortcutAction | null {
  switch (key) {
    case 'z':
      return { type: shift ? 'redo' : 'undo' };
    case 'y':
      return shift ? null : { type: 'redo' };
    case 'c':
      return shift ? null : { type: 'copy' };
    case 'x':
      return shift ? null : { type: 'cut' };
    case 'v':
      return shift ? null : { type: 'paste' };
    case 'd':
      return shift ? null : { type: 'duplicate' };
    case 'g':
      return { type: shift ? 'ungroup' : 'group' };
    case '0':
      return shift ? null : { type: 'fit' };
    case '1':
      return shift ? null : { type: 'zoom-100' };
    case 'enter':
      return shift ? null : { type: 'add-page' };
    case 'a':
      return shift ? null : { type: 'select-all' };
    case 'p':
      return shift ? null : { type: 'print' };
    case 'l':
      return shift ? { type: 'lock' } : null;
    default:
      return null;
  }
}

export function matchShortcut(input: KeyInput): ShortcutAction | null {
  if (input.key === 'ContextMenu' || (input.key === 'F10' && input.shiftKey && !input.ctrlKey && !input.metaKey && !input.altKey)) return { type: 'context-menu' };
  if ((input.ctrlKey || input.metaKey) && !input.altKey) {
    const bracket = input.code === 'BracketRight' || input.key === ']' || input.key === '}' ? 1 : input.code === 'BracketLeft' || input.key === '[' || input.key === '{' ? -1 : 0;
    if (bracket !== 0) return { type: 'layer', move: bracket > 0 ? (input.shiftKey ? 'front' : 'forward') : input.shiftKey ? 'back' : 'backward' };
  }
  if (input.altKey && (input.ctrlKey || input.metaKey) && !input.shiftKey) {
    const key = input.code === 'KeyC' ? 'c' : input.code === 'KeyV' ? 'v' : input.key.toLowerCase();
    if (key === 'c') return { type: 'copy-style' };
    if (key === 'v') return { type: 'paste-style' };
  }
  if (input.altKey) return null;
  if (input.ctrlKey || input.metaKey) return commandShortcut(input.key.toLowerCase(), input.shiftKey);
  if (input.key === 'Delete' || input.key === 'Backspace') return { type: 'delete' };
  if (input.key === 'PageUp' || input.key === 'PageDown') return input.shiftKey ? null : { type: 'page', delta: input.key === 'PageUp' ? -1 : 1 };
  const arrow = ARROWS[input.key];
  if (!arrow) return null;
  const step = input.shiftKey ? NUDGE_FAST : 1;
  return { type: 'nudge', dx: arrow[0] * step, dy: arrow[1] * step };
}

const TYPING_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

/** Mientras se escribe en un campo los atajos no existen. */
export function isTypingTarget(target: { tagName?: string; isContentEditable?: boolean } | null): boolean {
  if (!target) return false;
  return target.isContentEditable === true || TYPING_TAGS.has(target.tagName ?? '');
}
