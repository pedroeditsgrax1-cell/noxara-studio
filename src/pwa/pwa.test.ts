// Mejora, bloque 6: app instalable. Qué guarda el service worker, cuándo se registra, el
// manifiesto, los iconos y las cabeceras de Vercel.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import html from '../../index.html?raw';
import template from './sw-plantilla.js?raw';
import { ON_DEMAND_FILE, SHELL_PUBLIC, serviceWorkerSource, shellFiles } from './precache';
import { isAppleMobile, shouldRegister } from './register';

const ROOT = path.resolve(__dirname, '../..');

describe('lo que guarda el service worker', () => {
  const files = [
    'index.html',
    'sw.js',
    'assets/index-AAAA.js',
    'assets/index-BBBB.css',
    'assets/EditorWorkspace-CCCC.js',
    'assets/worker-DDDD.js',
    'assets/inter-latin-wght-normal-EEEE.woff2',
    'assets/inter-latin-wght-normal-FFFF.woff',
    'assets/ort.webgpu.bundle.min-GGGG.js',
    'assets/ort-wasm-simd-threaded.asyncify-HHHH.wasm',
    'assets/mp4-muxer-IIII.js',
    'assets/webm-muxer-JJJJ.js',
    'marca/logo-noxara.png',
  ];

  it('el armazón lleva la página, el código, los estilos, las fuentes y los iconos', () => {
    const { precache } = shellFiles(files);
    expect(precache).toEqual(expect.arrayContaining(['/index.html', '/assets/index-AAAA.js', '/assets/index-BBBB.css', '/assets/EditorWorkspace-CCCC.js', '/assets/worker-DDDD.js', '/assets/inter-latin-wght-normal-EEEE.woff2', ...SHELL_PUBLIC]));
    expect(precache).toContain('/manifest.webmanifest');
    expect(precache).toContain('/marca/icono-maskable-512.png');
  });

  it('lo pesado y opcional queda para cuando se use (IA, muxers, .woff); el logo grande y sw.js, fuera', () => {
    const { precache, known } = shellFiles(files);
    for (const heavy of ['ort.webgpu.bundle.min-GGGG.js', 'ort-wasm-simd-threaded.asyncify-HHHH.wasm', 'mp4-muxer-IIII.js', 'webm-muxer-JJJJ.js', 'inter-latin-wght-normal-FFFF.woff']) {
      expect(ON_DEMAND_FILE.test(`assets/${heavy}`), heavy).toBe(true);
      expect(precache).not.toContain(`/assets/${heavy}`);
      expect(known).toContain(`/assets/${heavy}`);
    }
    expect(precache).not.toContain('/sw.js');
    expect(precache).not.toContain('/marca/logo-noxara.png');
  });

  it('la plantilla recibe su configuración y no toca otros orígenes ni IndexedDB/OPFS', () => {
    const source = serviceWorkerSource(template, { version: 'abc123', ...shellFiles(files) });
    expect(source).toContain('"version":"abc123"');
    expect(source).not.toContain('__NOXARA_SW__');
    expect(source).toContain('url.origin !== self.location.origin');
    expect(source).not.toMatch(/indexedDB|navigator\.storage|getDirectory/);
    // Solo borra sus propias cachés.
    expect(source).toMatch(/startsWith\(`\$\{PREFIX\}armazon-`\)/);
    expect(() => serviceWorkerSource('sin marcador', { version: 'x', precache: [], known: [] })).toThrow();
  });
});

describe('registro', () => {
  it('solo en la versión compilada, con soporte y fuera del programa de Windows', () => {
    expect(shouldRegister({ prod: true, protocol: 'https:', supported: true })).toBe(true);
    expect(shouldRegister({ prod: true, protocol: 'http:', supported: true })).toBe(true);
    expect(shouldRegister({ prod: false, protocol: 'http:', supported: true })).toBe(false);
    expect(shouldRegister({ prod: true, protocol: 'app:', supported: true })).toBe(false);
    expect(shouldRegister({ prod: true, protocol: 'https:', supported: false })).toBe(false);
  });

  it('reconoce iPhone y iPad (también el iPad que dice ser Mac)', () => {
    expect(isAppleMobile('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 'iPhone', 5)).toBe(true);
    expect(isAppleMobile('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 5)).toBe(true);
    expect(isAppleMobile('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 0)).toBe(false);
    expect(isAppleMobile('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Win32', 0)).toBe(false);
  });
});

describe('manifiesto, iconos y cabeceras', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/manifest.webmanifest'), 'utf8')) as Record<string, unknown> & { icons: { src: string; sizes: string; purpose: string }[] };

  it('nombre, colores, modo, alcance e idioma', () => {
    expect(manifest).toMatchObject({ name: 'NOXARA STUDIO', short_name: 'NOXARA', display: 'standalone', start_url: '/', scope: '/', lang: 'es-MX', background_color: '#000000', theme_color: '#000000' });
    expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
  });

  it('iconos 192 y 512, normales y «maskable», que existen y son PNG del tamaño dicho', () => {
    for (const size of [192, 512]) {
      for (const purpose of ['any', 'maskable']) {
        const icon = manifest.icons.find((entry) => entry.sizes === `${size}x${size}` && entry.purpose === purpose);
        expect(icon, `${size} ${purpose}`).toBeDefined();
        const bytes = fs.readFileSync(path.join(ROOT, 'public', (icon as { src: string }).src));
        expect(bytes.subarray(1, 4).toString('ascii')).toBe('PNG');
        expect(bytes.readUInt32BE(16)).toBe(size);
        expect(bytes.readUInt32BE(20)).toBe(size);
      }
    }
  });

  it('vercel.json: reescritura intacta (menos /api, versión 1.2.3), sw.js y manifiesto sin caché, /assets inmutable', () => {
    const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8')) as { rewrites: unknown[]; headers: { source: string; headers: { key: string; value: string }[] }[] };
    expect(vercel.rewrites).toEqual([{ source: '/((?!api/).*)', destination: '/index.html' }]);
    const header = (source: string) => vercel.headers.find((entry) => entry.source === source)?.headers.find((entry) => entry.key === 'Cache-Control')?.value;
    expect(header('/sw.js')).toBe('no-cache');
    expect(header('/manifest.webmanifest')).toBe('no-cache');
    expect(header('/assets/(.*)')).toContain('immutable');
  });
});
