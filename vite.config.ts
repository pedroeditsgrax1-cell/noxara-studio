import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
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
