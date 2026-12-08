// NOXARA STUDIO para Windows: abre la web compilada (carpeta web/) en una ventana propia, sin
// navegador y sin conexión. La web se sirve con un protocolo propio, app://noxara/, que para
// Chromium es un sitio seguro normal: así funcionan IndexedDB, OPFS, Workers, WASM, WebGPU, etc.
'use strict';

const { app, BrowserWindow, dialog, protocol, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const SCHEME = 'app';
const HOST = 'noxara';
const ORIGIN = `${SCHEME}://${HOST}`;
const WEB = path.join(__dirname, '..', 'web');
const TITLE = 'NOXARA STUDIO';

// Tipos de archivo de la web compilada (los demás, como binario).
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.onnx': 'application/octet-stream',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

// Tiene que ir antes de que la app esté lista.
protocol.registerSchemesAsPrivileged([
  {
    scheme: SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true, codeCache: true },
  },
]);

// Una sola ventana: si se abre otra vez, se enseña la que ya está.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.whenReady().then(start);
  app.on('window-all-closed', () => app.quit());
}

/** Lee un archivo de web/ (dentro del paquete). Rutas sin archivo → index.html (la app decide la pantalla). */
async function serve(request) {
  const url = new URL(request.url);
  if (url.host !== HOST) return new Response('No encontrado', { status: 404 });
  let relative;
  try {
    relative = decodeURIComponent(url.pathname);
  } catch {
    return new Response('Ruta no válida', { status: 400 });
  }
  let file = path.normalize(path.join(WEB, relative));
  // Nada fuera de la carpeta de la web.
  if (file !== WEB && !file.startsWith(WEB + path.sep)) return new Response('No permitido', { status: 403 });
  let stat = await fs.promises.stat(file).catch(() => null);
  if (!stat || stat.isDirectory()) {
    // Una ruta de la app (/editor/…) se queda con index.html; un archivo que falta, 404.
    if (path.extname(relative) && !(stat && stat.isDirectory())) return new Response('No encontrado', { status: 404 });
    file = path.join(WEB, 'index.html');
  }
  const body = await fs.promises.readFile(file);
  const type = TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': type,
      'Content-Length': String(body.length),
      'Cache-Control': file.endsWith('index.html') ? 'no-cache' : 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
    },
  });
}

/** Solo se abren dentro las páginas de la propia app; lo demás va al navegador del sistema. */
function isInside(target) {
  try {
    return new URL(target).origin === ORIGIN;
  } catch {
    return false;
  }
}

function openOutside(target) {
  try {
    const { protocol: scheme } = new URL(target);
    if (scheme === 'https:' || scheme === 'http:' || scheme === 'mailto:') void shell.openExternal(target);
  } catch {
    /* enlace roto: no se hace nada */
  }
}

function start() {
  protocol.handle(SCHEME, (request) => serve(request).catch(() => new Response('Error al leer', { status: 500 })));

  const ses = session.defaultSession;
  // Permisos: solo para la propia app (portapapeles, pantalla completa, micrófono/cámara si se piden…).
  ses.setPermissionRequestHandler((contents, _permission, callback, details) => {
    callback(isInside(details.requestingUrl ?? contents.getURL()));
  });
  ses.setPermissionCheckHandler((_contents, _permission, origin) => origin === ORIGIN || origin === `${ORIGIN}/`);

  // Descargas (PNG, MP4, .noxara…): diálogo «Guardar como» en la carpeta Descargas.
  const testFolder = process.env.NOXARA_PRUEBA_DESCARGAS;
  ses.on('will-download', (_event, item) => {
    if (testFolder) {
      item.setSavePath(path.join(testFolder, item.getFilename()));
      return;
    }
    item.setSaveDialogOptions({
      title: 'Guardar archivo',
      defaultPath: path.join(app.getPath('downloads'), item.getFilename()),
      buttonLabel: 'Guardar',
    });
  });

  const win = new BrowserWindow({
    title: TITLE,
    width: 1400,
    height: 880,
    minWidth: 360,
    minHeight: 560,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#000000',
    icon: path.join(__dirname, '..', 'build', 'icono.ico'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  });
  win.removeMenu();
  win.once('ready-to-show', () => {
    win.maximize();
    win.show();
  });
  // El título de la ventana es siempre el del programa.
  win.on('page-title-updated', (event) => event.preventDefault());

  const contents = win.webContents;
  contents.setWindowOpenHandler(({ url }) => {
    if (!isInside(url)) openOutside(url);
    return { action: 'deny' };
  });
  contents.on('will-navigate', (event, url) => {
    if (!isInside(url)) {
      event.preventDefault();
      openOutside(url);
    }
  });
  // Si la app avisa de que algo no se guardó, se pregunta antes de cerrar.
  contents.on('will-prevent-unload', (event) => {
    const choice = dialog.showMessageBoxSync(win, {
      type: 'warning',
      title: TITLE,
      message: 'Hay cambios que no se pudieron guardar.',
      detail: '¿Quieres cerrar de todas formas? Se perderán.',
      buttons: ['Cerrar de todas formas', 'Cancelar'],
      defaultId: 1,
      cancelId: 1,
      noLink: true,
    });
    if (choice === 0) event.preventDefault();
  });

  void win.loadURL(`${ORIGIN}/`);
}
