// Versión 1.2.5: las notas de una versión (el Markdown de GitHub Releases) convertidas en bloques
// sencillos para mostrarlas en la app sin meter HTML ajeno. Puro.

export type Inline = { kind: 'text' | 'bold' | 'code'; text: string } | { kind: 'link'; text: string; href: string };

export type NoteBlock = { kind: 'heading'; text: Inline[] } | { kind: 'item'; text: Inline[] } | { kind: 'paragraph'; text: Inline[] };

/** **negritas**, `código` y [enlaces](https://…). Lo demás queda como texto. */
export function parseInline(line: string): Inline[] {
  const parts: Inline[] = [];
  const pattern = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g;
  let last = 0;
  for (let match = pattern.exec(line); match; match = pattern.exec(line)) {
    if (match.index > last) parts.push({ kind: 'text', text: line.slice(last, match.index) });
    if (match[1] !== undefined) parts.push({ kind: 'bold', text: match[1] });
    else if (match[2] !== undefined) parts.push({ kind: 'code', text: match[2] });
    else parts.push({ kind: 'link', text: match[3] ?? '', href: match[4] ?? '' });
    last = match.index + match[0].length;
  }
  if (last < line.length) parts.push({ kind: 'text', text: line.slice(last) });
  return parts;
}

export function parseNotes(markdown: string): NoteBlock[] {
  const blocks: NoteBlock[] = [];
  for (const raw of markdown.replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('```')) continue;
    // El título «# NOXARA STUDIO 1.2.5» ya lo dice la ventana.
    if (/^#\s/.test(line)) continue;
    const heading = /^#{2,6}\s+(.*)$/.exec(line);
    if (heading) blocks.push({ kind: 'heading', text: parseInline(heading[1] ?? '') });
    else if (/^[-*•]\s+/.test(line)) blocks.push({ kind: 'item', text: parseInline(line.replace(/^[-*•]\s+/, '')) });
    else blocks.push({ kind: 'paragraph', text: parseInline(line) });
  }
  return blocks;
}

/** ¿`a` es más nueva que `b`? (1.2.10 > 1.2.9). */
export function isNewer(a: string, b: string): boolean {
  const pa = a.replace(/^v/, '').split('.').map(Number);
  const pb = b.replace(/^v/, '').split('.').map(Number);
  for (let index = 0; index < Math.max(pa.length, pb.length); index++) {
    const x = pa[index] ?? 0;
    const y = pb[index] ?? 0;
    if (x !== y) return x > y;
  }
  return false;
}
