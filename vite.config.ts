import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { serviceWorkerSource, shellFiles } from './src/pwa/precache.ts';

/**
 * Service worker propio (mejora, bloque 6): al terminar de compilar escribe `dist/sw.js` con la
 * lista de archivos del armazón y una versión que cambia si cambia cualquiera de ellos. Solo en la
 * compilación: `npm run dev` no tiene service worker.
 */
function noxaraServiceWorker(): Plugin {
  let outDir = 'dist';
  let root = '.';
  return {
    name: 'noxara-service-worker',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      root = config.root;
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const files: string[] = [];
      const walk = (dir: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) walk(full);
          else files.push(path.relative(outDir, full).replace(/\\/g, '/'));
        }
      };
      walk(outDir);
      const lists = shellFiles(files.filter((file) => file !== 'sw.js'));
      const hash = createHash('sha256');
      for (const url of lists.precache) hash.update(url).update(fs.readFileSync(path.join(outDir, url.slice(1))));
      const template = fs.readFileSync(path.resolve(root, 'src/pwa/sw-plantilla.js'), 'utf8');
      const version = hash.digest('hex').slice(0, 12);
      fs.writeFileSync(path.join(outDir, 'sw.js'), serviceWorkerSource(template, { version, ...lists }));
      // Versión 1.2.5: qué versión está publicada (la ventana «Hay una nueva actualización» la lee).
      const app = JSON.parse(fs.readFileSync(path.resolve(root, 'package.json'), 'utf8')) as { version: string };
      fs.writeFileSync(path.join(outDir, 'version.json'), JSON.stringify({ version: app.version, build: version }));
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), noxaraServiceWorker()],
  server: { port: 3000 },
  // onnxruntime-web (modo IA) busca sus archivos .wasm junto a sí mismo: sin preempaquetar en
  // desarrollo, igual que en la versión compilada. Solo se descarga si se usa la IA.
  // mp4-muxer y gifenc (Etapa 9) solo se importan al exportar: se preempaquetan al arrancar para
  // que en desarrollo Vite no recargue la página la primera vez que alguien exporta.
  // webm-muxer (Etapa 10), igual: solo al exportar WebM.
  optimizeDeps: { exclude: ['onnxruntime-web'], include: ['mp4-muxer', 'webm-muxer', 'gifenc'] },
  worker: { format: 'es' },
  preview: { port: 3000 },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
    // Vitest vacía los CSS: las pruebas de temas necesitan leer el archivo real.
    css: { include: [/global\.css/] },
  },
});
