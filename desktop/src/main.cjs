// NOXARA STUDIO para Windows: abre la web compilada (carpeta web/) en una ventana propia, sin
// navegador y sin conexión. La web se sirve con un protocolo propio, app://noxara/, que para
// Chromium es un sitio seguro normal: así funcionan IndexedDB, OPFS, Workers, WASM, WebGPU, etc.
'use strict';

const { app, BrowserWindow, dialog, ipcMain, net, protocol, session, shell } = require('electron');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const SCHEME = 'app';
const HOST = 'noxara';
const ORIGIN = `${SCHEME}://${HOST}`;
const WEB = path.join(__dirname, '..', 'web');
const TITLE = 'NOXARA STUDIO';
// Versión 1.2.2: el inicio de sesión con Google se hace en la web publicada, en el navegador.
const WEB_LOGIN = 'https://noxara-studio.vercel.app/';
const LOGIN_TIMEOUT_MS = 5 * 60 * 1000;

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

// Versión 1.2.2: archivos .noxara abiertos con doble clic, en espera de que la web los pida.
const MAX_OPEN_BYTES = 2 * 1024 * 1024 * 1024;
const openQueue = [];

function noxaraArgs(argv) {
  return argv.slice(1).filter((arg) => typeof arg === 'string' && arg.toLowerCase().endsWith('.noxara'));
}

function queueFiles(files) {
  const fresh = files.map((file) => path.resolve(file)).filter((file) => !openQueue.includes(file));
  if (fresh.length === 0) return;
  openQueue.push(...fresh);
  const [win] = BrowserWindow.getAllWindows();
  if (win) win.webContents.send('noxara:archivo-nuevo');
}

queueFiles(noxaraArgs(process.argv));
// macOS manda el archivo con este evento (en Windows llega en los argumentos).
app.on('open-file', (event, file) => {
  event.preventDefault();
  queueFiles([file]);
});

ipcMain.handle('noxara:archivo-abierto', async () => {
  while (openQueue.length > 0) {
    const file = openQueue.shift();
    try {
      const stat = await fs.promises.stat(file);
      if (!stat.isFile() || stat.size > MAX_OPEN_BYTES) continue;
      return { name: path.basename(file), bytes: new Uint8Array(await fs.promises.readFile(file)) };
    } catch {
      // Archivo movido o sin permiso: se sigue con el siguiente.
    }
  }
  return null;
});

// Una sola ventana: si se abre otra vez, se enseña la que ya está.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    const [win] = BrowserWindow.getAllWindows();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
    queueFiles(noxaraArgs(argv));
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
  // Node no calcula el «origin» de un protocolo propio (da "null"): se comparan protocolo y host.
  try {
    const url = new URL(target);
    return url.protocol === `${SCHEME}:` && url.host === HOST;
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

// ---- Inicio de sesión con Google (versión 1.2.2) ----
// Google no deja iniciar sesión dentro de una ventana de app, así que se abre la web de Noxara en
// el navegador. Al terminar, la web manda el pase de Google a un servidor que solo existe un
// momento en este equipo (127.0.0.1) y que solo acepta la clave de este intento.
const LOGIN_DONE_PAGE = `<!doctype html><html lang="es"><meta charset="utf-8"><title>NOXARA STUDIO</title>
<body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#000;color:#fff;font:16px system-ui,sans-serif">
<div style="text-align:center;padding:24px"><h1 style="font-size:22px">Listo</h1><p>Ya puedes volver a NOXARA STUDIO.</p></div></body></html>`;
let pendingLogin = null;

async function readGoogleProfile(accessToken, clientId) {
  // Google confirma que el permiso es para Noxara (aud) y luego da el perfil de la cuenta.
  const info = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`);
  if (!info.ok) throw new Error('google-invalid');
  const token = await info.json();
  if (token.aud !== clientId && token.azp !== clientId) throw new Error('google-invalid');
  const response = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!response.ok) throw new Error('google-invalid');
  const user = await response.json();
  const verified = user.email_verified === true || user.email_verified === 'true';
  if (!verified || typeof user.sub !== 'string' || typeof user.email !== 'string') throw new Error('google-invalid');
  return {
    sub: user.sub,
    email: user.email,
    name: typeof user.name === 'string' && user.name.trim() ? user.name : user.email,
    picture: typeof user.picture === 'string' && user.picture.startsWith('https://') ? user.picture : null,
  };
}

// Versión 1.2.5: con `drive`, en vez del perfil devuelve el permiso de Drive (solo si Google confirma
// que es para Noxara y que trae el permiso de archivos propios).
async function readDriveToken(accessToken, clientId) {
  const info = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`);
  if (!info.ok) throw new Error('google-invalid');
  const token = await info.json();
  if (token.aud !== clientId && token.azp !== clientId) throw new Error('google-invalid');
  if (!String(token.scope || '').split(' ').includes('https://www.googleapis.com/auth/drive.file')) throw new Error('google-no-drive');
  return accessToken;
}

function googleSignIn(clientId, drive = false) {
  if (pendingLogin) pendingLogin.cancel();
  return new Promise((resolve, reject) => {
    const state = crypto.randomBytes(16).toString('hex');
    let settled = false;
    const server = http.createServer((request, response) => {
      const url = new URL(request.url || '/', 'http://127.0.0.1');
      if (url.pathname !== '/callback') {
        response.writeHead(404).end();
        return;
      }
      const credential = url.searchParams.get('credential');
      if (url.searchParams.get('state') !== state || !credential) {
        response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Solicitud no válida.');
        return;
      }
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }).end(LOGIN_DONE_PAGE);
      finish(() => (drive ? readDriveToken(credential, clientId) : readGoogleProfile(credential, clientId)).then(resolve, reject));
    });
    const timer = setTimeout(() => finish(() => reject(new Error('google-timeout'))), LOGIN_TIMEOUT_MS);
    function finish(next) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      server.close();
      if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
      pendingLogin = null;
      next();
    }
    pendingLogin = { cancel: () => finish(() => reject(new Error('google-cancelled'))) };
    server.on('error', (error) => finish(() => reject(error)));
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      void shell.openExternal(`${WEB_LOGIN}?escritorio-login=${port}&state=${state}${drive ? '&alcance=drive' : ''}`);
    });
  });
}

ipcMain.handle('noxara:google', async (event, clientId) => {
  // Solo la propia app puede pedirlo, y solo con un ID de cliente de Google con forma válida.
  if (!isInside(event.senderFrame ? event.senderFrame.url : '')) throw new Error('No permitido');
  if (typeof clientId !== 'string' || !/^[\w-]+\.apps\.googleusercontent\.com$/.test(clientId)) {
    throw new Error('google-not-configured');
  }
  const profile = await googleSignIn(clientId);
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }
  return profile;
});

ipcMain.handle('noxara:google-drive', async (event, clientId) => {
  if (!isInside(event.senderFrame ? event.senderFrame.url : '')) throw new Error('No permitido');
  if (typeof clientId !== 'string' || !/^[\w-]+\.apps\.googleusercontent\.com$/.test(clientId)) throw new Error('google-not-configured');
  const token = await googleSignIn(clientId, true);
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }
  return token;
});

// Imágenes arrastradas desde una página web (versión 1.2.2). El navegador no deja leerlas desde
// la app (CORS); aquí se descargan, solo por http(s), solo si son imágenes y hasta 60 MB.
const MAX_DROPPED_IMAGE = 60 * 1024 * 1024;

ipcMain.handle('noxara:descargar-imagen', async (event, url) => {
  if (!isInside(event.senderFrame ? event.senderFrame.url : '')) throw new Error('No permitido');
  let parsed;
  try {
    parsed = new URL(String(url));
  } catch {
    throw new Error('url-invalida');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new Error('url-invalida');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await net.fetch(parsed.href, { signal: controller.signal, credentials: 'omit' });
    if (!response.ok) throw new Error('descarga-fallida');
    const type = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!type.startsWith('image/')) throw new Error('no-es-imagen');
    const declared = Number(response.headers.get('content-length') || 0);
    if (declared > MAX_DROPPED_IMAGE) throw new Error('muy-grande');
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > MAX_DROPPED_IMAGE) throw new Error('muy-grande');
    return { bytes, type };
  } finally {
    clearTimeout(timer);
  }
});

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
      preload: path.join(__dirname, 'preload.cjs'),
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
  win.once('ready-to-show', () => setTimeout(() => setupUpdates(win), 8000));
}

// Actualización automática. Versión 1.2.2: busca la versión nueva en GitHub Releases y la descarga
// sin molestar. Versión 1.2.5: la pregunta la hace Noxara con su propia ventana («Hay una nueva
// actualización»): «Sí» instala y reinicia; «No» sigue con la versión que tiene y vuelve a preguntar
// la próxima vez que se abra el programa (ya no se instala sola al cerrar).
// Los proyectos viven en los datos del programa y no se tocan al actualizar.
const UPDATE_EVERY = 6 * 60 * 60 * 1000;

let updater = null;
const update = { version: null, ready: false, installWhenReady: false };

function tellUpdate(win) {
  if (!win || win.isDestroyed() || !update.version) return;
  win.webContents.send('noxara:actualizacion', { version: update.version, lista: update.ready });
}

ipcMain.handle('noxara:version-app', () => app.getVersion());

ipcMain.handle('noxara:actualizar-ahora', async () => {
  if (!updater || !update.version) return false;
  if (update.ready) {
    setImmediate(() => updater.quitAndInstall(true, true));
    return true;
  }
  update.installWhenReady = true;
  return true;
});

ipcMain.handle('noxara:buscar-actualizacion', async () => {
  if (!updater) return { estado: 'sin-actualizador', version: app.getVersion() };
  try {
    const result = await updater.checkForUpdates();
    const latest = result && result.updateInfo && result.updateInfo.version;
    const newer = latest && latest !== app.getVersion() && result.isUpdateAvailable !== false;
    return { estado: newer ? 'nueva' : 'al-dia', version: newer ? latest : app.getVersion() };
  } catch (error) {
    return { estado: 'error', version: app.getVersion() };
  }
});

function setupUpdates(win) {
  if (!app.isPackaged) return;
  try {
    ({ autoUpdater: updater } = require('electron-updater'));
  } catch {
    return;
  }
  updater.autoDownload = true;
  updater.autoInstallOnAppQuit = false;
  updater.on('error', (error) => console.warn('[actualizar]', error && error.message));
  updater.on('update-available', (info) => {
    update.version = info.version;
    tellUpdate(win);
  });
  updater.on('update-downloaded', (info) => {
    update.version = info.version;
    update.ready = true;
    if (update.installWhenReady) {
      updater.quitAndInstall(true, true);
      return;
    }
    tellUpdate(win);
  });
  // Si la página se recarga, vuelve a enterarse.
  win.webContents.on('did-finish-load', () => tellUpdate(win));
  const check = () => updater.checkForUpdates().catch(() => undefined);
  void check();
  setInterval(check, UPDATE_EVERY).unref();
}
