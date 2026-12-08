// Copia la web compilada (../dist) a desktop/web, que es lo que abre la app de escritorio.
// Antes hay que compilar la web en la carpeta principal con `npm run build`.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const from = path.resolve(__dirname, '..', '..', 'dist');
const to = path.resolve(__dirname, '..', 'web');
if (!fs.existsSync(path.join(from, 'index.html'))) {
  console.error('No encuentro la web compilada en', from, '— ejecuta `npm run build` en la carpeta principal.');
  process.exit(1);
}
fs.rmSync(to, { recursive: true, force: true });
fs.cpSync(from, to, { recursive: true });
console.log('Web copiada a', to);
