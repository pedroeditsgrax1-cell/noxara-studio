// Escribe los SVG del logo en public/marca/ a partir de src/brand/logo.ts (mejora, bloque 3).
// Uso, dentro de app/: node scripts/generate-logo.mjs  (Node 23.6 o más: lee TypeScript sin compilar).
// Los PNG de respaldo (favicon-32.png y apple-touch-icon.png) se sacan de estos SVG con un
// navegador; ver CONSTRUCCION.md, «Mejora, bloque 3». El logo original (logo-noxara.png) no se toca.
import fs from 'node:fs';
import path from 'node:path';
import { LOGO_FILES, logoSvg } from '../src/brand/logo.ts';

const OUT = path.resolve('public/marca');
for (const [variant, file] of Object.entries(LOGO_FILES)) {
  fs.writeFileSync(path.join(OUT, file), logoSvg(variant));
  console.log(file);
}
