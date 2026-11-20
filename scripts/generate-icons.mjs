// Genera src/core/elements/icon-data.ts con los trazados de los iconos elegidos de Lucide.
// Lucide tiene licencia ISC. Uso, dentro de app/: node scripts/generate-icons.mjs
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const NAMES = `activity alarm-clock anchor apple archive armchair award baby backpack badge-check banana bed beer bell bike bird
bookmark book-open bot briefcase brush bug building-2 bus cake calculator calendar camera car carrot cat chart-bar chart-line
chart-pie check chef-hat church circle-alert circle-check clipboard-list clock cloud cloud-rain cloud-sun code coffee compass
cookie credit-card crown cup-soda diamond dices dog dollar-sign download droplet dumbbell ear earth eye factory feather
file-text film fingerprint fish flag flame flask-conical flower-2 folder footprints gamepad-2 gem gift glasses globe
graduation-cap guitar hammer hand-heart handshake headphones heart house ice-cream-cone image infinity key lamp languages
laptop leaf lightbulb link lock luggage mail map map-pin medal megaphone message-circle mic milestone monitor moon mountain
mouse-pointer-2 music newspaper package palette paperclip party-popper paw-print pen-tool pencil percent phone piggy-bank
pill pizza plane plug printer puzzle qr-code quote receipt recycle rocket scissors search send settings share-2 shield ship
shirt shopping-bag shopping-cart smartphone smile snowflake sparkles sprout star stethoscope store sun sunset tag target tent
thumbs-up ticket timer train-front tree-pine trees trending-up trophy truck tv umbrella university user users utensils video
wallet wand-sparkles watch waves wifi wind wine wrench zap`.split(/\s+/);

const ROOT = path.resolve('node_modules/lucide-react/dist/esm/icons');
const OUT = path.resolve('src/core/elements/icon-data.ts');

/** Algunos nombres son alias de otro archivo: se sigue la referencia. */
function realFile(name) {
  const file = path.join(ROOT, `${name}.mjs`);
  const alias = /export \{ default \} from '\.\/([^']+)'/.exec(fs.readFileSync(file, 'utf8'));
  return alias ? path.join(ROOT, alias[1]) : file;
}

const entries = [];
for (const name of NAMES) {
  if (!fs.existsSync(path.join(ROOT, `${name}.mjs`))) {
    console.log(`No existe en esta versión: ${name}`);
    continue;
  }
  const { __iconData: data } = await import(pathToFileURL(realFile(name)).href);
  const nodes = data.node.map(([tag, attrs]) => {
    const { key: _key, ...rest } = attrs;
    return [tag, rest];
  });
  entries.push(`  '${name}': ${JSON.stringify(nodes)},`);
}

fs.writeFileSync(
  OUT,
  `// Generado por scripts/generate-icons.mjs. Iconos de Lucide, licencia ISC.\n` +
    `export const ICON_NODES: Record<string, [string, Record<string, string | number>][]> = {\n${entries.join('\n')}\n};\n`,
);
console.log(`${entries.length} iconos`);
