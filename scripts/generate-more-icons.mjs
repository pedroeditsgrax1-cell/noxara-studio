// Genera src/core/elements/icon-data-more.ts con TODOS los iconos de Lucide (licencia ISC) que no
// están ya en la lista corta. Se cargan aparte, solo al buscar en «Más iconos».
// Uso: node scripts/generate-more-icons.mjs /ruta/a/lucide (una copia del repositorio lucide-icons/lucide).
import fs from 'node:fs';
import path from 'node:path';

const source = process.argv[2];
if (!source) throw new Error('Falta la ruta de la copia de lucide-icons/lucide');
const ICONS = path.join(source, 'icons');
const OUT = path.resolve('src/core/elements/icon-data-more.ts');
const SHORT = fs.readFileSync(path.resolve('src/core/elements/icon-data.ts'), 'utf8');
const short = new Set([...SHORT.matchAll(/^  '([a-z0-9-]+)':/gm)].map((match) => match[1]));

// Logotipos de marcas: son marcas registradas, no se incluyen.
const BRANDS = new Set(
  'chromium chrome codepen codesandbox dribbble facebook figma framer github gitlab instagram linkedin pocket slack trello twitch twitter youtube'.split(' '),
);
const TAGS = ['path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon'];

const entries = [];
for (const file of fs.readdirSync(ICONS).filter((name) => name.endsWith('.svg')).sort()) {
  const name = file.slice(0, -4);
  if (short.has(name) || BRANDS.has(name)) continue;
  const meta = JSON.parse(fs.readFileSync(path.join(ICONS, `${name}.json`), 'utf8'));
  if (meta.deprecated) continue;
  const svg = fs.readFileSync(path.join(ICONS, file), 'utf8');
  const nodes = [];
  for (const match of svg.matchAll(/<(\w+)\s([^>]*?)\/?>/g)) {
    const [, tag, rawAttrs] = match;
    if (!TAGS.includes(tag)) continue;
    const attrs = {};
    for (const [, key, value] of rawAttrs.matchAll(/([\w-]+)="([^"]*)"/g)) attrs[key] = value;
    nodes.push([tag, attrs]);
  }
  if (nodes.length === 0) continue;
  const tags = (meta.tags ?? []).filter((tag) => !tag.startsWith('$')).join(' ');
  entries.push(`  ${JSON.stringify(name)}: [${JSON.stringify(tags)}, ${JSON.stringify(nodes)}],`);
}

fs.writeFileSync(
  OUT,
  `// Generado por scripts/generate-more-icons.mjs. Iconos de Lucide (https://lucide.dev), licencia ISC.\n` +
    `// Nombre → [palabras clave en inglés, piezas].\n` +
    `export const MORE_ICON_NODES: Record<string, [string, [string, Record<string, string>][]]> = {\n${entries.join('\n')}\n};\n`,
);
console.log(`${entries.length} iconos`);
