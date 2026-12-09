#!/usr/bin/env node
// Servidor MCP de NOXARA STUDIO: conecta cualquier app de IA compatible con MCP (Claude Desktop,
// Cursor, VS Code, LM Studio, Claude Code…) con Noxara abierta en el navegador o en la app de
// escritorio. Sin dependencias: solo Node 18 o más nuevo (Claude Desktop ya trae el suyo).
//
//   App de IA ⇄ (stdio, JSON-RPC)  ⇄ este servidor ⇄ (WebSocket en 127.0.0.1) ⇄ Noxara
//
// Seguridad: solo escucha en 127.0.0.1 (nada de fuera del equipo puede entrar) y solo acepta
// conexiones cuyo origen sea Noxara. Por stdout solo viaja el protocolo; los avisos van a stderr.
'use strict';

const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const VERSION = '1.2.3';
const PORT = Number(process.env.NOXARA_PORT) || 8765;
const APP_URL = 'https://noxara-studio.vercel.app';
const KNOWN_PROTOCOLS = ['2024-11-05', '2025-03-26', '2025-06-18', '2025-11-25'];
const MAX_MESSAGE = 400 * 1024 * 1024;
const MAX_TEXT = 80000;

const log = (...args) => console.error('[noxara-mcp]', ...args);
process.on('uncaughtException', (error) => log('Error inesperado:', error && error.stack ? error.stack : error));
process.on('unhandledRejection', (error) => log('Promesa rechazada:', error));

// ---------------------------------------------------------------------------
// Orígenes permitidos: la web publicada, la app de escritorio (app://) y el modo desarrollo.
// ---------------------------------------------------------------------------
const EXTRA_ORIGINS = new Set(
  String(process.env.NOXARA_ORIGINS || '')
    .split(',')
    .map((value) => value.trim().replace(/\/+$/, ''))
    .filter(Boolean),
);

function originAllowed(origin) {
  const value = String(origin || '').replace(/\/+$/, '');
  if (!value) return false;
  if (value === APP_URL || EXTRA_ORIGINS.has(value)) return true;
  if (value.startsWith('app://')) return true;
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(value);
}

// ---------------------------------------------------------------------------
// WebSocket mínimo (RFC 6455) sobre node:http, solo lo que este puente necesita.
// ---------------------------------------------------------------------------
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

class WsConnection {
  /** `client`: true cuando este proceso es quien se conecta (sus tramas van enmascaradas). */
  constructor(socket, onMessage, onClose, client = false) {
    this.client = client;
    this.socket = socket;
    this.onMessage = onMessage;
    this.onClose = onClose;
    this.chunks = [];
    this.size = 0;
    this.fragments = [];
    this.fragmentSize = 0;
    this.alive = true;
    this.closed = false;
    socket.setNoDelay(true);
    socket.on('data', (chunk) => this.receive(chunk));
    socket.on('close', () => this.finish());
    socket.on('error', () => this.finish());
  }

  take(bytes) {
    const all = this.chunks.length === 1 ? this.chunks[0] : Buffer.concat(this.chunks, this.size);
    const head = all.subarray(0, bytes);
    const rest = all.subarray(bytes);
    this.chunks = rest.length ? [rest] : [];
    this.size = rest.length;
    return head;
  }

  peek(bytes) {
    if (this.chunks.length > 1 && this.chunks[0].length < bytes) {
      const all = Buffer.concat(this.chunks, this.size);
      this.chunks = [all];
    }
    return this.chunks[0].subarray(0, bytes);
  }

  receive(chunk) {
    this.chunks.push(chunk);
    this.size += chunk.length;
    while (!this.closed && this.size >= 2) {
      const first = this.peek(Math.min(this.size, 14));
      const fin = (first[0] & 0x80) !== 0;
      const opcode = first[0] & 0x0f;
      const masked = (first[1] & 0x80) !== 0;
      let length = first[1] & 0x7f;
      let offset = 2;
      if (length === 126) {
        if (first.length < 4) return;
        length = first.readUInt16BE(2);
        offset = 4;
      } else if (length === 127) {
        if (first.length < 10) return;
        const big = first.readBigUInt64BE(2);
        if (big > BigInt(MAX_MESSAGE)) return this.close(1009);
        length = Number(big);
        offset = 10;
      }
      // Del navegador siempre llegan enmascaradas; del servidor, nunca.
      if (masked === this.client) return this.close(1002);
      const maskLength = masked ? 4 : 0;
      if (first.length < offset + maskLength) return;
      if (this.size < offset + maskLength + length) return;
      const frame = this.take(offset + maskLength + length);
      const payload = Buffer.from(frame.subarray(offset + maskLength));
      if (masked) {
        const mask = frame.subarray(offset, offset + 4);
        for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
      }
      this.handleFrame(fin, opcode, payload);
    }
  }

  handleFrame(fin, opcode, payload) {
    if (opcode === 0x8) return this.close(1000);
    if (opcode === 0x9) return this.writeFrame(0xa, payload);
    if (opcode === 0xa) {
      this.alive = true;
      return;
    }
    if (opcode !== 0x0 && opcode !== 0x1 && opcode !== 0x2) return this.close(1002);
    this.fragments.push(payload);
    this.fragmentSize += payload.length;
    if (this.fragmentSize > MAX_MESSAGE) return this.close(1009);
    if (!fin) return;
    const text = Buffer.concat(this.fragments, this.fragmentSize).toString('utf8');
    this.fragments = [];
    this.fragmentSize = 0;
    this.alive = true;
    this.onMessage(text);
  }

  writeFrame(opcode, payload) {
    if (this.closed) return;
    const length = payload.length;
    const maskBit = this.client ? 0x80 : 0;
    let header;
    if (length < 126) {
      header = Buffer.from([0x80 | opcode, maskBit | length]);
    } else if (length < 65536) {
      header = Buffer.alloc(4);
      header[0] = 0x80 | opcode;
      header[1] = maskBit | 126;
      header.writeUInt16BE(length, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = 0x80 | opcode;
      header[1] = maskBit | 127;
      header.writeBigUInt64BE(BigInt(length), 2);
    }
    if (this.client) {
      const mask = crypto.randomBytes(4);
      const masked = Buffer.from(payload);
      for (let i = 0; i < masked.length; i++) masked[i] ^= mask[i & 3];
      this.socket.write(Buffer.concat([header, mask]));
      if (length) this.socket.write(masked);
      return;
    }
    this.socket.write(header);
    if (length) this.socket.write(payload);
  }

  send(value) {
    this.writeFrame(0x1, Buffer.from(JSON.stringify(value), 'utf8'));
  }

  ping() {
    if (!this.alive) return this.finish();
    this.alive = false;
    this.writeFrame(0x9, Buffer.alloc(0));
  }

  close(code = 1000) {
    if (this.closed) return;
    const payload = Buffer.alloc(2);
    payload.writeUInt16BE(code, 0);
    this.writeFrame(0x8, payload);
    this.socket.end();
    this.finish();
  }

  finish() {
    if (this.closed) return;
    this.closed = true;
    this.socket.destroy();
    this.onClose(this);
  }
}

// ---------------------------------------------------------------------------
// Conexión con Noxara
// ---------------------------------------------------------------------------
let app = null;
let appInfo = null;
let clientInfo = null;
let sequence = 0;
const pending = new Map();

const PRETTY_CLIENTS = {
  'claude-ai': 'Claude',
  'claude-code': 'Claude Code',
  'cursor-vscode': 'Cursor',
  'visual studio code': 'VS Code',
  lmstudio: 'LM Studio',
  'lm-studio': 'LM Studio',
  'windsurf-client': 'Windsurf',
};

function clientName() {
  if (!clientInfo) return null;
  const raw = String(clientInfo.title || clientInfo.name || '').trim();
  return PRETTY_CLIENTS[raw.toLowerCase()] || raw || null;
}

function greetApp() {
  if (app) app.send({ hello: { cliente: clientName(), servidor: VERSION } });
}

function onAppMessage(connection, text) {
  let message;
  try {
    message = JSON.parse(text);
  } catch {
    return;
  }
  if (message.hello) {
    appInfo = message.hello;
    log(`Noxara ${appInfo.version || ''} conectada${appInfo.escritorio ? ' (app de escritorio)' : ''}.`);
    // Versión 1.2.3: Noxara trae sus propias herramientas; si cambiaron, se avisa a la app de IA.
    if (Array.isArray(appInfo.herramientas)) setAppTools(appInfo.herramientas);
    return;
  }
  const waiting = pending.get(message.id);
  if (!waiting) return;
  pending.delete(message.id);
  clearTimeout(waiting.timer);
  if (message.error) waiting.reject(new Error(message.error));
  else waiting.resolve(message.result);
}

function onAppClose(connection) {
  if (app !== connection) return;
  app = null;
  appInfo = null;
  for (const [id, waiting] of pending) {
    clearTimeout(waiting.timer);
    waiting.reject(new Error('Noxara se desconectó antes de responder.'));
    pending.delete(id);
  }
  log('Noxara se desconectó.');
}

function callApp(method, params = {}, timeoutMs = 45000) {
  if (!app && relay) return callThroughRelay(method, params, timeoutMs);
  return new Promise((resolve, reject) => {
    if (!app) {
      reject(
        new Error(
          'Noxara no está conectada. Pide a la persona que abra Noxara (web o app de escritorio), entre a ' +
            'Configuración → «Conexión con IA (MCP)», encienda «Permitir que una app de IA use Noxara» y deje la ventana abierta.',
        ),
      );
      return;
    }
    const id = ++sequence;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error('Noxara tardó demasiado en responder.'));
    }, timeoutMs);
    pending.set(id, { resolve, reject, timer });
    app.send({ id, method, params });
  });
}

// Página de estado. Noxara la consulta para explicar por qué no conecta (conector apagado,
// navegador que bloquea la red local o dirección no permitida).
const httpServer = http.createServer((request, response) => {
  const origin = request.headers.origin;
  const allowed = originAllowed(origin);
  const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
  if (origin) {
    headers['access-control-allow-origin'] = String(origin);
    headers['vary'] = 'Origin';
    headers['access-control-allow-private-network'] = 'true';
  }
  if (request.method === 'OPTIONS') {
    headers['access-control-allow-methods'] = 'GET';
    headers['access-control-allow-headers'] = '*';
    response.writeHead(204, headers);
    response.end();
    return;
  }
  response.writeHead(200, headers);
  // A una página ajena solo se le dice que su dirección no está permitida.
  const body = origin && !allowed
    ? { servidor: 'noxara-mcp', origenPermitido: false }
    : { servidor: 'noxara-mcp', version: VERSION, origenPermitido: true, noxaraConectada: Boolean(app), app: clientName() };
  response.end(JSON.stringify(body));
});

httpServer.on('upgrade', (request, socket) => {
  const key = request.headers['sec-websocket-key'];
  if (!key || String(request.headers.upgrade || '').toLowerCase() !== 'websocket') {
    socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
    return;
  }
  if (!request.headers.origin && request.headers['x-noxara-relay'] === '1') {
    acceptRelayPeer(request, socket, String(key));
    return;
  }
  if (!originAllowed(request.headers.origin)) {
    log('Conexión rechazada desde', request.headers.origin || '(sin origen)', '— si es tu Noxara, agrégala en «Direcciones extra» del conector.');
    socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
    return;
  }
  const accept = crypto.createHash('sha1').update(String(key) + WS_GUID).digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  const connection = new WsConnection(
    socket,
    (text) => onAppMessage(connection, text),
    (closed) => onAppClose(closed),
  );
  if (app) {
    // Una sola Noxara a la vez: la ventana nueva toma la conexión y la anterior se entera.
    app.send({ bye: 'reemplazada' });
    app.close(1000);
  }
  app = connection;
  greetApp();
});

// ---------------------------------------------------------------------------
// Varias copias del conector. Algunas apps de IA abren una copia por ventana o modo (por ejemplo
// Claude Desktop con Cowork o Code). Solo una puede escuchar en el puerto: esa es la principal y
// Noxara se conecta a ella. Las demás le pasan sus peticiones por una conexión de relevo, que
// solo puede abrir un programa del propio equipo (un navegador siempre manda «Origin»).
// ---------------------------------------------------------------------------
const peers = new Set();

function acceptRelayPeer(request, socket, key) {
  const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  const peer = new WsConnection(
    socket,
    (text) => {
      let message;
      try {
        message = JSON.parse(text);
      } catch {
        return;
      }
      const ask = message && message.relay;
      if (!ask) return;
      const timeout = Math.min(Number(ask.timeout) || 45000, 300000);
      callApp(String(ask.method), ask.params || {}, timeout).then(
        (result) => peer.send({ relayResult: { id: ask.id, result } }),
        (error) => peer.send({ relayResult: { id: ask.id, error: error && error.message ? error.message : String(error) } }),
      );
    },
    (closed) => peers.delete(closed),
  );
  peers.add(peer);
  log('Otra copia del conector se conectó para pasar sus peticiones.');
}

let relay = null;
let relayConnecting = false;
let relaySequence = 0;
const relayPending = new Map();

function callThroughRelay(method, params, timeoutMs) {
  return new Promise((resolve, reject) => {
    const id = ++relaySequence;
    const timer = setTimeout(() => {
      relayPending.delete(id);
      reject(new Error('Noxara tardó demasiado en responder.'));
    }, timeoutMs + 5000);
    relayPending.set(id, { resolve, reject, timer });
    relay.send({ relay: { id, method, params, timeout: timeoutMs } });
  });
}

function onRelayMessage(text) {
  let message;
  try {
    message = JSON.parse(text);
  } catch {
    return;
  }
  const answer = message && message.relayResult;
  if (!answer) return;
  const waiting = relayPending.get(answer.id);
  if (!waiting) return;
  relayPending.delete(answer.id);
  clearTimeout(waiting.timer);
  if (answer.error) waiting.reject(new Error(answer.error));
  else waiting.resolve(answer.result);
}

function onRelayClose(connection) {
  if (relay !== connection) return;
  relay = null;
  for (const [id, waiting] of relayPending) {
    clearTimeout(waiting.timer);
    waiting.reject(new Error('La copia principal del conector se cerró. Vuelve a intentarlo en unos segundos.'));
    relayPending.delete(id);
  }
  // Quizá la principal ya no existe: esta copia intenta ocupar su lugar.
  if (!listening) listen();
}

function connectRelay() {
  if (listening || relay || relayConnecting) return;
  relayConnecting = true;
  const key = crypto.randomBytes(16).toString('base64');
  const request = http.request({
    host: '127.0.0.1',
    port: PORT,
    headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': key, 'x-noxara-relay': '1' },
  });
  request.on('upgrade', (response, socket, head) => {
    relayConnecting = false;
    const expected = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
    if (response.headers['sec-websocket-accept'] !== expected) {
      socket.destroy();
      setTimeout(listen, 5000);
      return;
    }
    const connection = new WsConnection(socket, onRelayMessage, onRelayClose, true);
    relay = connection;
    if (head && head.length) connection.receive(head);
    log('Esta copia pasa sus peticiones a la copia principal del conector.');
  });
  request.on('response', (response) => {
    // Responde algo que no es el conector (otro programa usa el puerto).
    relayConnecting = false;
    response.resume();
    log(`El puerto ${PORT} lo usa otro programa. Cambia el puerto en el conector y en Noxara.`);
    setTimeout(listen, 5000);
  });
  request.on('error', () => {
    relayConnecting = false;
    setTimeout(listen, 2000);
  });
  request.end();
}

let listening = false;
let busyWarned = false;
function listen() {
  if (listening) return;
  try {
    httpServer.listen(PORT, '127.0.0.1');
  } catch {
    // Ya estaba intentando: el evento «error» o «listening» decide.
  }
}
httpServer.on('listening', () => {
  listening = true;
  busyWarned = false;
  if (relay) relay.close(1000);
  log(`Esperando a Noxara en ws://127.0.0.1:${PORT}`);
});
httpServer.on('error', (error) => {
  if (error && error.code === 'EADDRINUSE') {
    if (!busyWarned) log(`El puerto ${PORT} ya lo usa otra copia del conector: esta le pasará sus peticiones.`);
    busyWarned = true;
    connectRelay();
    return;
  }
  log('Error del servidor local:', error && error.message);
});
listen();
setInterval(() => relay && relay.ping(), 25000).unref();
setInterval(() => app && app.ping(), 25000).unref();

// ---------------------------------------------------------------------------
// Herramientas
// ---------------------------------------------------------------------------
const GUIDE = `GUÍA DE NOXARA STUDIO

MEDIDAS: x, y, width y height van en PÍXELES del documento, con el origen arriba a la izquierda.
Un diseño en mm a 300 ppp mide px = mm × 300 / 25.4 (1 mm ≈ 11.81 px). noxara_crear_proyecto y
noxara_resumen dicen el tamaño en píxeles. fontSize también va en píxeles: puntos × dpi / 72.
COLORES: #RGB, #RRGGBB o #RRGGBBAA (con transparencia).

PROYECTO Y PÁGINA: si no indicas «proyecto», se usa el que está abierto en el editor; si no indicas
«pagina», la que se está viendo. Las páginas se cuentan desde 1. Con el proyecto abierto, cada cambio
se ve al momento y la persona puede deshacerlo con Ctrl+Z.

OBJETOS (solo escribe lo que quieras distinto; lo demás se completa):
Todos: { type, x, y, width, height, name?, rotation? (grados), opacity? (0-1), locked?, visible?,
         shadow?: { color, blur, offsetX, offsetY } | null }
- rect: fill, stroke|null, strokeWidth, gradient|null {angle, from, to}, cornerRadius
- ellipse: fill, stroke, strokeWidth, gradient
- polygon: lo de ellipse + sides (3 o más)
- star: lo de ellipse + points, innerRatio (0.1 a 0.95)
- line: stroke, strokeWidth, dash ("solid"|"dashed"|"dotted"), startCap/endCap ("none"|"arrow"|"triangle"|"circle").
  Es horizontal y centrada en su caja; se orienta con rotation.
- text: text, fontFamily, fontSize, fontWeight (100-900), italic, underline, color, align ("left"|"center"|"right"),
  lineHeight, letterSpacing, stroke|null, strokeWidth, gradient|null, curve (-100 a 100),
  box?: {color, padding, radius} (caja detrás de cada línea). El texto se ajusta al width de su caja.
- vector: viewWidth, viewHeight, parts: [{ d (ruta SVG: M L H V C S Q T A Z), fill|null, stroke|null,
  strokeWidth, opacity, linecap ("butt"|"round"|"square"), linejoin ("miter"|"round"|"bevel"),
  fillRule ("nonzero"|"evenodd"), transform: [a,b,c,d,e,f] | null }]  → iconos y siluetas
- image: src (id de una imagen de la Biblioteca), fit ("cover" recorta para llenar | "contain" cabe completa).
  Para no deformarla, usa la proporción anchoPx/altoPx que da noxara_listar_imagenes.
- frame: hueco para foto con forma: shape ("circle"|"rounded"|"squircle"|"arch"|"hexagon"|"diamond"|"heart"|"star"|"blob"|"ticket"),
  fill, src? (id de imagen de la Biblioteca o null), fit
- group: children: [objetos], con x/y RELATIVOS a la caja del grupo

IMÁGENES: noxara_listar_imagenes da los ids de las imágenes que la persona tiene en su Biblioteca
(puedes buscar por nombre). noxara_importar_imagen sube a la Biblioteca una imagen de la computadora
(ruta completa) y devuelve su id. No inventes ids.

CÓDIGOS QR: noxara_crear_qr pone un QR vectorial con un enlace o texto (redes, WhatsApp, WiFi).
Usa color oscuro sobre fondo claro y al menos 2 cm de lado si se va a imprimir.

EXPORTAR: noxara_exportar_imagen (PNG/JPG/WebP), noxara_exportar_pdf (para imprimir, 300 ppp) y
noxara_exportar_video (MP4) guardan los archivos en Descargas (o en «carpeta») y dicen la ruta.

VIDEOS: crea el proyecto con tipo "video" (1080×1920 vertical o 1920×1080 horizontal). Cada página es
una escena: noxara_ajustar_escena le da duración (segundos) y transición (none, fade, slide, push,
zoom, wipe). noxara_animar_objeto: entrada/salida (appear, fade, slide, zoom, pop, spin, drop; con
direccion left|right|up|down y duracion en segundos), enfasis (pulse, wiggle, flash, float, turn),
inicio y fin en segundos desde el inicio de su escena. noxara_agregar_musica crea música propia
(estilos: energetico, tranquilo, corporativo, epico, lofi, electronico, hiphop, synthwave, acustico,
suspenso, alegre, ambiental). Para la voz, usa un audio ya hecho con noxara_agregar_audio.
noxara_agregar_audio pone un MP3/WAV de la computadora. noxara_agregar_subtitulos pone subtítulos con
tiempos (estilos: clasico, grande, caja, resaltada, cinta, neon, minimo). Revisa con noxara_ver_pagina
y al final exporta con noxara_exportar_video.

Ejemplo de imagen: {"type":"image","src":"ID_DE_LA_BIBLIOTECA","x":0,"y":0,"width":800,"height":600,"fit":"cover"}
Ejemplo: {"type":"text","x":80,"y":60,"width":900,"height":120,"text":"GOJO","fontFamily":"Oswald Variable","fontSize":96,"fontWeight":700,"color":"#FFFFFF"}

FUENTES INCLUIDAS: Inter Variable, Sora Variable, Montserrat Variable, Nunito Variable, Space Grotesk
Variable, Oswald Variable, Bebas Neue, Anton, Abril Fatface, Playfair Display Variable, Lora Variable,
Pacifico, Lobster, Dancing Script Variable, Caveat Variable, JetBrains Mono Variable.

FONDO DE PÁGINA: "#FFFFFF", {type:"solid", color} o {type:"linear", angle, from, to} (angle 90 = de arriba abajo).

FLUJO: noxara_estado → noxara_crear_proyecto (o usar el abierto) → noxara_agregar_objetos (hasta 200
por llamada) → noxara_ver_pagina para MIRAR el resultado y corregir → repetir. Para repetir un diseño,
noxara_agregar_pagina con «duplicar». Los ids que devuelve agregar_objetos sirven para editar, ordenar o eliminar.`;

const projectProp = { type: 'string', description: 'Id o nombre del proyecto. Si se omite, el que está abierto en el editor.' };
const pageProp = { anyOf: [{ type: 'integer' }, { type: 'string' }], description: 'Número de página (desde 1), id o nombre. Si se omite, la que se ve en el editor.' };
const backgroundProp = { anyOf: [{ type: 'string' }, { type: 'object' }], description: 'Color "#RRGGBB" o {type:"linear", angle, from, to}.' };

function textResult(value) {
  let text = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  if (text.length > MAX_TEXT) text = `${text.slice(0, MAX_TEXT)}\n… (recortado: pide menos datos, por ejemplo leer_pagina sin «completo»)`;
  return { content: [{ type: 'text', text }] };
}

const forward = (method, timeout) => async (args) => textResult(await callApp(method, args, timeout));

async function outputFolder(carpeta) {
  const folder = carpeta ? path.resolve(String(carpeta)) : path.join(os.homedir(), 'Downloads');
  await fs.mkdir(folder, { recursive: true });
  return folder;
}

async function uniquePath(folder, fileName) {
  const parsed = path.parse(path.basename(fileName));
  let candidate = path.join(folder, parsed.base);
  for (let n = 2; n < 1000; n++) {
    try {
      await fs.access(candidate);
      candidate = path.join(folder, `${parsed.name} (${n})${parsed.ext}`);
    } catch {
      return candidate;
    }
  }
  return candidate;
}

const TOOLS = [
  {
    name: 'noxara_guia',
    title: 'Guía de Noxara',
    description: 'Explica cómo describir páginas y objetos (medidas, tipos, fuentes, fondos). Léela antes de crear diseños.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    run: async () => textResult(GUIDE),
  },
  {
    name: 'noxara_estado',
    title: 'Estado de Noxara',
    description: 'Comprueba si Noxara está conectada y qué proyecto, página y selección tiene abiertos.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    run: forward('estado'),
  },
  {
    name: 'noxara_listar_proyectos',
    title: 'Listar proyectos',
    description: 'Lista los proyectos guardados en Noxara (nombre, id, tamaño, páginas).',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    run: forward('listar_proyectos'),
  },
  {
    name: 'noxara_crear_proyecto',
    title: 'Crear proyecto',
    description: 'Crea un diseño vacío del tamaño indicado y lo abre en el editor. Devuelve su tamaño en píxeles.',
    inputSchema: {
      type: 'object',
      properties: {
        nombre: { type: 'string' },
        ancho: { type: 'number', exclusiveMinimum: 0 },
        alto: { type: 'number', exclusiveMinimum: 0 },
        unidad: { type: 'string', enum: ['px', 'mm', 'cm', 'in'], description: 'Por omisión px.' },
        dpi: { type: 'number', description: 'Por omisión 72 en px y 300 en mm, cm o in.' },
        abrir: { type: 'boolean', description: 'Abrirlo en el editor (por omisión sí).' },
      },
      required: ['nombre', 'ancho', 'alto'],
    },
    run: forward('crear_proyecto'),
  },
  {
    name: 'noxara_resumen',
    title: 'Resumen del proyecto',
    description: 'Tamaño en píxeles, páginas y fondos de un proyecto.',
    inputSchema: { type: 'object', properties: { proyecto: projectProp } },
    annotations: { readOnlyHint: true },
    run: forward('resumen'),
  },
  {
    name: 'noxara_leer_pagina',
    title: 'Leer página',
    description: 'Objetos de una página: ids, tipos, posiciones y textos. Con completo=true devuelve todas sus propiedades.',
    inputSchema: { type: 'object', properties: { proyecto: projectProp, pagina: pageProp, completo: { type: 'boolean' } } },
    annotations: { readOnlyHint: true },
    run: forward('leer_pagina'),
  },
  {
    name: 'noxara_ver_pagina',
    title: 'Ver página',
    description: 'Dibuja una página y la devuelve como imagen para revisar cómo se ve.',
    inputSchema: {
      type: 'object',
      properties: { proyecto: projectProp, pagina: pageProp, lado: { type: 'integer', minimum: 256, maximum: 2000, description: 'Lado mayor en píxeles (por omisión 1200).' } },
    },
    annotations: { readOnlyHint: true },
    run: async (args) => {
      const result = await callApp('ver_pagina', args, 120000);
      return {
        content: [
          { type: 'image', data: result.base64, mimeType: result.mime || 'image/jpeg' },
          { type: 'text', text: `Página ${result.pagina}, vista a ${result.anchoPx} × ${result.altoPx} px (escala ${result.escala}).` },
        ],
      };
    },
  },
  {
    name: 'noxara_agregar_objetos',
    title: 'Agregar objetos',
    description: 'Agrega textos, formas, líneas, dibujos vectoriales, imágenes de la Biblioteca, marcos o grupos a una página (hasta 200). Ver noxara_guia.',
    inputSchema: {
      type: 'object',
      properties: {
        proyecto: projectProp,
        pagina: pageProp,
        objetos: { type: 'array', minItems: 1, maxItems: 200, items: { type: 'object' } },
      },
      required: ['objetos'],
    },
    run: forward('agregar_objetos', 90000),
  },
  {
    name: 'noxara_editar_objeto',
    title: 'Editar objeto',
    description: 'Cambia propiedades de un objeto por su id (posición, colores, texto, fuente…).',
    inputSchema: {
      type: 'object',
      properties: { proyecto: projectProp, objeto: { type: 'string', description: 'Id del objeto' }, cambios: { type: 'object' } },
      required: ['objeto', 'cambios'],
    },
    run: forward('editar_objeto', 90000),
  },
  {
    name: 'noxara_eliminar_objetos',
    title: 'Eliminar objetos',
    description: 'Elimina objetos por id.',
    inputSchema: {
      type: 'object',
      properties: { proyecto: projectProp, objetos: { type: 'array', minItems: 1, items: { type: 'string' } } },
      required: ['objetos'],
    },
    annotations: { destructiveHint: true },
    run: forward('eliminar_objetos', 90000),
  },
  {
    name: 'noxara_ordenar_objeto',
    title: 'Ordenar capa',
    description: 'Mueve un objeto al frente, atrás, una capa arriba o una abajo.',
    inputSchema: {
      type: 'object',
      properties: { proyecto: projectProp, objeto: { type: 'string' }, mover: { type: 'string', enum: ['frente', 'atras', 'subir', 'bajar'] } },
      required: ['objeto', 'mover'],
    },
    run: forward('ordenar_objeto', 90000),
  },
  {
    name: 'noxara_agregar_pagina',
    title: 'Agregar página',
    description: 'Agrega una página vacía al final, o una copia de otra con «duplicar».',
    inputSchema: {
      type: 'object',
      properties: { proyecto: projectProp, nombre: { type: 'string' }, fondo: backgroundProp, duplicar: pageProp },
    },
    run: forward('agregar_pagina', 90000),
  },
  {
    name: 'noxara_cambiar_pagina',
    title: 'Cambiar página',
    description: 'Cambia el fondo o el nombre de una página.',
    inputSchema: { type: 'object', properties: { proyecto: projectProp, pagina: pageProp, fondo: backgroundProp, nombre: { type: 'string' } } },
    run: forward('cambiar_pagina', 90000),
  },
  {
    name: 'noxara_eliminar_pagina',
    title: 'Eliminar página',
    description: 'Elimina una página (un proyecto conserva al menos una).',
    inputSchema: { type: 'object', properties: { proyecto: projectProp, pagina: pageProp }, required: ['pagina'] },
    annotations: { destructiveHint: true },
    run: forward('eliminar_pagina', 90000),
  },
  {
    name: 'noxara_abrir_proyecto',
    title: 'Abrir proyecto',
    description: 'Abre un proyecto en el editor de Noxara.',
    inputSchema: { type: 'object', properties: { proyecto: projectProp }, required: ['proyecto'] },
    run: forward('abrir_proyecto'),
  },
  {
    name: 'noxara_exportar_proyecto',
    title: 'Exportar proyecto',
    description: 'Guarda el proyecto como archivo .noxara en una carpeta de la computadora (por omisión, Descargas).',
    inputSchema: { type: 'object', properties: { proyecto: projectProp, carpeta: { type: 'string', description: 'Ruta completa de la carpeta.' } } },
    run: async (args) => {
      const result = await callApp('exportar_proyecto', { proyecto: args.proyecto }, 180000);
      const folder = args.carpeta ? path.resolve(String(args.carpeta)) : path.join(os.homedir(), 'Downloads');
      await fs.mkdir(folder, { recursive: true });
      const target = await uniquePath(folder, result.nombreArchivo || 'proyecto.noxara');
      await fs.writeFile(target, Buffer.from(String(result.base64), 'base64'));
      return textResult({ guardado: target, fuentesOmitidas: result.fuentesOmitidas || [] });
    },
  },
  {
    name: 'noxara_animar_objeto',
    title: 'Animar objeto',
    description: 'Pone (o quita con animacion=null) la animación de un objeto: entrada, salida, énfasis y cuándo aparece y se va (segundos desde el inicio de su escena).',
    inputSchema: {
      type: 'object',
      properties: {
        proyecto: projectProp,
        objeto: { type: 'string', description: 'Id del objeto.' },
        animacion: {
          anyOf: [
            {
              type: 'object',
              properties: {
                entrada: { anyOf: [{ type: 'string' }, { type: 'object' }], description: 'Tipo ("fade") o {tipo, direccion, duracion, suavizado}.' },
                salida: { anyOf: [{ type: 'string' }, { type: 'object' }, { type: 'null' }] },
                enfasis: { anyOf: [{ type: 'string' }, { type: 'object' }, { type: 'null' }], description: 'Tipo o {tipo, duracion}.' },
                inicio: { type: 'number', minimum: 0, description: 'Segundos.' },
                fin: { anyOf: [{ type: 'number' }, { type: 'null' }], description: 'Segundos; null = hasta que acaba la escena.' },
              },
            },
            { type: 'null' },
          ],
        },
      },
      required: ['objeto', 'animacion'],
    },
    run: forward('animar_objeto'),
  },
  {
    name: 'noxara_ajustar_escena',
    title: 'Duración y transición de escena',
    description: 'Cambia cuánto dura una página (escena de video) y con qué transición entra.',
    inputSchema: {
      type: 'object',
      properties: {
        proyecto: projectProp,
        pagina: pageProp,
        duracion: { type: 'number', minimum: 0.5, maximum: 600, description: 'Segundos.' },
        transicion: { anyOf: [{ type: 'string', enum: ['none', 'fade', 'slide', 'push', 'zoom', 'wipe'] }, { type: 'object' }], description: 'Tipo o {tipo, duracion}.' },
      },
    },
    run: forward('ajustar_escena'),
  },
  {
    name: 'noxara_agregar_subtitulos',
    title: 'Agregar subtítulos',
    description: 'Pone subtítulos en una escena: lista de {texto, inicio, fin} en segundos desde el inicio de la escena, o el texto de un .srt.',
    inputSchema: {
      type: 'object',
      properties: {
        proyecto: projectProp,
        pagina: pageProp,
        subtitulos: {
          type: 'array',
          items: { type: 'object', properties: { texto: { type: 'string' }, inicio: { type: 'number', minimum: 0, description: 'Segundos.' }, fin: { type: 'number', minimum: 0, description: 'Segundos.' } }, required: ['texto', 'inicio', 'fin'] },
        },
        srt: { type: 'string', description: 'Contenido de un archivo .srt (en lugar de «subtitulos»).' },
        estilo: { type: 'string', enum: ['clasico', 'grande', 'caja', 'resaltada', 'cinta', 'neon', 'minimo'] },
      },
    },
    run: forward('agregar_subtitulos', 120000),
  },
  {
    name: 'noxara_agregar_musica',
    title: 'Agregar música',
    description: 'Crea música propia (sin derechos de autor) y la pone al inicio de la escena. Baja sola mientras suena una voz (ducking).',
    inputSchema: {
      type: 'object',
      properties: {
        proyecto: projectProp,
        pagina: pageProp,
        estilo: { type: 'string', enum: ['energetico', 'tranquilo', 'corporativo', 'epico', 'lofi', 'electronico', 'hiphop', 'synthwave', 'acustico', 'suspenso', 'alegre', 'ambiental'] },
        segundos: { type: 'number', minimum: 5, maximum: 180 },
        bucle: { type: 'boolean', description: 'Sin principio ni final, para repetir.' },
        variante: { type: 'integer', minimum: 0, description: 'Otra melodía del mismo estilo.' },
        volumen: { type: 'number', minimum: 0, maximum: 1 },
        ducking: { type: 'boolean', description: 'Bajar la música cuando hay voz (por omisión sí).' },
      },
    },
    run: forward('agregar_musica', 180000),
  },
  {
    name: 'noxara_crear_qr',
    title: 'Crear código QR',
    description: 'Pone un código QR propio (dibujo vectorial, nítido al imprimir) con un enlace o texto: redes sociales, WhatsApp (https://wa.me/52...), WiFi (WIFI:T:WPA;S:red;P:clave;;), etc.',
    inputSchema: {
      type: 'object',
      properties: {
        proyecto: projectProp,
        pagina: pageProp,
        contenido: { type: 'string', description: 'Enlace o texto que guarda el código.' },
        x: { type: 'number', description: 'Esquina izquierda en px.' },
        y: { type: 'number', description: 'Esquina superior en px.' },
        tamano: { type: 'number', minimum: 40, description: 'Lado en px (por omisión 400). Para imprimir, al menos 2 cm.' },
        color: { type: 'string', description: 'Color de los puntos (#RRGGBB). Oscuro sobre fondo claro.' },
        color_esquinas: { type: 'string', description: 'Color de los tres cuadros de las esquinas.' },
        fondo: { type: ['string', 'null'], description: 'Color del fondo, o null para transparente.' },
        puntos: { type: 'string', enum: ['square', 'dots', 'rounded'] },
        esquinas: { type: 'string', enum: ['square', 'rounded', 'circle'] },
        nombre: { type: 'string' },
      },
      required: ['contenido'],
    },
    run: forward('crear_qr', 60000),
  },
  {
    name: 'noxara_agregar_audio',
    title: 'Agregar audio de la computadora',
    description: 'Pone un audio (MP3, WAV, OGG o M4A) que está en la computadora, en una escena y un segundo.',
    inputSchema: {
      type: 'object',
      properties: {
        proyecto: projectProp,
        pagina: pageProp,
        ruta: { type: 'string', description: 'Ruta completa del archivo.' },
        inicio: { type: 'number', minimum: 0, description: 'Segundos.' },
        volumen: { type: 'number', minimum: 0, maximum: 1 },
      },
      required: ['ruta'],
    },
    run: async (args) => {
      const { ruta, ...rest } = args;
      const file = path.resolve(String(ruta || ''));
      const stat = await fs.stat(file).catch(() => null);
      if (!stat || !stat.isFile()) throw new Error(`No encuentro el archivo ${file}.`);
      if (stat.size > 200 * 1024 * 1024) throw new Error('El audio es demasiado grande (máximo 200 MB).');
      const bytes = await fs.readFile(file);
      return textResult(await callApp('agregar_audio', { ...rest, base64: bytes.toString('base64'), nombre: path.basename(file) }, 180000));
    },
  },
  {
    name: 'noxara_listar_imagenes',
    title: 'Imágenes de la Biblioteca',
    description: 'Lista las imágenes de la Biblioteca de Noxara (id, nombre, tamaño) para ponerlas en un diseño con type "image" o en un frame.',
    inputSchema: { type: 'object', properties: { buscar: { type: 'string', description: 'Parte del nombre (opcional).' } } },
    annotations: { readOnlyHint: true },
    run: forward('listar_imagenes'),
  },
  {
    name: 'noxara_importar_imagen',
    title: 'Subir imagen a la Biblioteca',
    description: 'Sube a la Biblioteca de Noxara una imagen (PNG, JPG, WebP, GIF o SVG) que está en la computadora y devuelve su id.',
    inputSchema: { type: 'object', properties: { ruta: { type: 'string', description: 'Ruta completa del archivo.' } }, required: ['ruta'] },
    run: async (args) => {
      const file = path.resolve(String(args.ruta || ''));
      const stat = await fs.stat(file).catch(() => null);
      if (!stat || !stat.isFile()) throw new Error(`No encuentro el archivo ${file}.`);
      if (stat.size > 60 * 1024 * 1024) throw new Error('La imagen es demasiado grande (máximo 60 MB).');
      const bytes = await fs.readFile(file);
      return textResult(await callApp('importar_imagen', { base64: bytes.toString('base64'), nombre: path.basename(file) }, 120000));
    },
  },
  {
    name: 'noxara_exportar_imagen',
    title: 'Exportar imagen',
    description: 'Guarda páginas como PNG, JPG o WebP en una carpeta (por omisión, Descargas). Devuelve las rutas.',
    inputSchema: {
      type: 'object',
      properties: {
        proyecto: projectProp,
        paginas: { type: 'array', items: { anyOf: [{ type: 'integer' }, { type: 'string' }] }, description: 'Páginas (desde 1). Sin lista, todas.' },
        formato: { type: 'string', enum: ['png', 'jpg', 'webp'], description: 'Por omisión png.' },
        escala: { type: 'number', minimum: 0.1, maximum: 4, description: '1 = tamaño real (por omisión).' },
        transparente: { type: 'boolean', description: 'Sin el fondo de la página (PNG y WebP).' },
        carpeta: { type: 'string', description: 'Ruta completa de la carpeta.' },
      },
    },
    run: async (args) => {
      const { carpeta, ...rest } = args;
      const result = await callApp('exportar_imagen', rest, 600000);
      const folder = await outputFolder(carpeta);
      const saved = [];
      for (const file of result.archivos || []) {
        const target = await uniquePath(folder, file.nombreArchivo);
        await fs.writeFile(target, Buffer.from(String(file.base64), 'base64'));
        saved.push(target);
      }
      return textResult({ guardados: saved, anchoPx: result.anchoPx, altoPx: result.altoPx, reducido: result.reducido });
    },
  },
  {
    name: 'noxara_exportar_pdf',
    title: 'Exportar PDF',
    description: 'Guarda el diseño como PDF (para imprimir: 300 ppp por omisión) en una carpeta (por omisión, Descargas).',
    inputSchema: {
      type: 'object',
      properties: {
        proyecto: projectProp,
        paginas: { type: 'array', items: { anyOf: [{ type: 'integer' }, { type: 'string' }] }, description: 'Páginas (desde 1). Sin lista, todas.' },
        ppp: { type: 'integer', enum: [72, 150, 300], description: 'Puntos por pulgada. Por omisión 300.' },
        sinPerdida: { type: 'boolean', description: 'Imágenes sin compresión JPEG (archivo más pesado).' },
        carpeta: { type: 'string', description: 'Ruta completa de la carpeta.' },
      },
    },
    run: async (args) => {
      const { carpeta, ...rest } = args;
      const result = await callApp('exportar_pdf', rest, 900000);
      const target = await uniquePath(await outputFolder(carpeta), result.nombreArchivo || 'diseño.pdf');
      await fs.writeFile(target, Buffer.from(String(result.base64), 'base64'));
      return textResult({ guardado: target, paginas: result.paginas });
    },
  },
  {
    name: 'noxara_exportar_video',
    title: 'Exportar video',
    description: 'Guarda el diseño animado como video MP4 (o WebM) con su música y voces, en una carpeta (por omisión, Descargas). Puede tardar varios minutos.',
    inputSchema: {
      type: 'object',
      properties: {
        proyecto: projectProp,
        paginas: { type: 'array', items: { anyOf: [{ type: 'integer' }, { type: 'string' }] }, description: 'Páginas (escenas). Sin lista, todas.' },
        formato: { type: 'string', enum: ['mp4', 'webm'] },
        resolucion: { type: 'string', enum: ['real', '1080', '720'], description: 'Por omisión 1080.' },
        fps: { type: 'integer', enum: [24, 30, 60], description: 'Por omisión 30.' },
        calidad: { type: 'string', enum: ['high', 'medium', 'low'] },
        carpeta: { type: 'string', description: 'Ruta completa de la carpeta.' },
      },
    },
    run: async (args) => {
      const { carpeta, ...rest } = args;
      const result = await callApp('exportar_video', rest, 3600000);
      const target = await uniquePath(await outputFolder(carpeta), result.nombreArchivo || 'video.mp4');
      await fs.writeFile(target, Buffer.from(String(result.base64), 'base64'));
      return textResult({ guardado: target });
    },
  },
  {
    name: 'noxara_importar_archivo',
    title: 'Importar archivo',
    description: 'Abre en Noxara un archivo .noxara (o un documento .json) que esté en la computadora.',
    inputSchema: {
      type: 'object',
      properties: { ruta: { type: 'string', description: 'Ruta completa del archivo.' }, abrir: { type: 'boolean' } },
      required: ['ruta'],
    },
    run: async (args) => {
      const file = path.resolve(String(args.ruta || ''));
      const extension = path.extname(file).toLowerCase();
      if (extension !== '.noxara' && extension !== '.json') throw new Error('Solo se pueden importar archivos .noxara o .json.');
      const stat = await fs.stat(file).catch(() => null);
      if (!stat || !stat.isFile()) throw new Error(`No encuentro el archivo ${file}.`);
      if (stat.size > 300 * 1024 * 1024) throw new Error('El archivo es demasiado grande (máximo 300 MB).');
      const bytes = await fs.readFile(file);
      return textResult(await callApp('importar_archivo', { base64: bytes.toString('base64'), nombre: path.basename(file), abrir: args.abrir }, 180000));
    },
  },
];

const TOOL_BY_NAME = new Map(TOOLS.map((tool) => [tool.name, tool]));

// ---------------------------------------------------------------------------
// Versión 1.2.3: herramientas que trae Noxara. Así una versión nueva de Noxara agrega
// herramientas sin que haya que volver a instalar este conector.
// ---------------------------------------------------------------------------
let appTools = new Map();
let initialized = false;

function setAppTools(list) {
  const next = new Map();
  for (const item of list) {
    if (!item || typeof item.name !== 'string' || typeof item.metodo !== 'string' || TOOL_BY_NAME.has(item.name)) continue;
    next.set(item.name, {
      name: item.name,
      title: String(item.title || item.name),
      description: String(item.description || ''),
      inputSchema: item.inputSchema && typeof item.inputSchema === 'object' ? item.inputSchema : { type: 'object', properties: {} },
      annotations: item.annotations && typeof item.annotations === 'object' ? item.annotations : undefined,
      run: forward(item.metodo, Number(item.espera) || 45000),
    });
  }
  const changed = JSON.stringify([...next.keys()].sort()) !== JSON.stringify([...appTools.keys()].sort());
  appTools = next;
  if (changed && initialized) send({ jsonrpc: '2.0', method: 'notifications/tools/list_changed' });
}

/** Con varias copias de Noxara (relevo), las herramientas se piden directamente. */
async function refreshAppTools() {
  if (appTools.size > 0) return;
  try {
    const list = await callApp('herramientas', {}, 2500);
    if (Array.isArray(list)) setAppTools(list);
  } catch {
    // Noxara cerrada o versión anterior a la 1.2.3: solo las herramientas propias del conector.
  }
}

function toolDefinition({ name, title, description, inputSchema, annotations }) {
  return { name, title, description, inputSchema, annotations: { title, ...(annotations || {}) } };
}

const INSTRUCTIONS =
  'Herramientas para crear y editar diseños en NOXARA STUDIO. Lee noxara_guia antes del primer diseño, ' +
  'trabaja en píxeles y usa noxara_ver_pagina para revisar el resultado. Sin «proyecto», se usa el abierto en el editor.';

// ---------------------------------------------------------------------------
// MCP por stdio (JSON-RPC 2.0, un mensaje por línea)
// ---------------------------------------------------------------------------
function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function reply(id, result) {
  send({ jsonrpc: '2.0', id, result });
}

function replyError(id, code, message) {
  send({ jsonrpc: '2.0', id, error: { code, message } });
}

async function handle(message) {
  if (!message || typeof message !== 'object' || Array.isArray(message)) return;
  const { id, method, params } = message;
  if (typeof method !== 'string') return; // respuesta del cliente: no se espera ninguna
  const isRequest = id !== undefined && id !== null;
  if (!isRequest) return; // notificaciones: initialized, cancelled…

  switch (method) {
    case 'initialize': {
      clientInfo = (params && params.clientInfo) || null;
      const requested = params && params.protocolVersion;
      const protocolVersion = KNOWN_PROTOCOLS.includes(requested) ? requested : KNOWN_PROTOCOLS[KNOWN_PROTOCOLS.length - 1];
      log(`Conectado con ${clientName() || 'una app de IA'} (protocolo ${protocolVersion}).`);
      greetApp();
      return reply(id, {
        protocolVersion,
        capabilities: { tools: { listChanged: true } },
        serverInfo: { name: 'noxara', title: 'NOXARA STUDIO', version: VERSION },
        instructions: INSTRUCTIONS,
      });
    }
    case 'ping':
      return reply(id, {});
    case 'tools/list':
      initialized = true;
      await refreshAppTools();
      return reply(id, { tools: [...TOOLS, ...appTools.values()].map(toolDefinition) });
    case 'tools/call': {
      if (!TOOL_BY_NAME.has(params && params.name) && !appTools.has(params && params.name)) await refreshAppTools();
      const tool = TOOL_BY_NAME.get(params && params.name) || appTools.get(params && params.name);
      if (!tool) return replyError(id, -32602, `Herramienta desconocida: ${params && params.name}`);
      try {
        return reply(id, await tool.run((params && params.arguments) || {}));
      } catch (error) {
        return reply(id, { content: [{ type: 'text', text: error && error.message ? error.message : String(error) }], isError: true });
      }
    }
    case 'resources/list':
      return reply(id, { resources: [] });
    case 'resources/templates/list':
      return reply(id, { resourceTemplates: [] });
    case 'prompts/list':
      return reply(id, { prompts: [] });
    default:
      return replyError(id, -32601, `Método no disponible: ${method}`);
  }
}

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  input += chunk;
  let newline = input.indexOf('\n');
  while (newline !== -1) {
    const line = input.slice(0, newline).trim();
    input = input.slice(newline + 1);
    if (line) {
      let message;
      try {
        message = JSON.parse(line);
      } catch {
        replyError(null, -32700, 'JSON inválido');
        message = null;
      }
      if (message) Promise.resolve(handle(message)).catch((error) => log('Error al atender', error));
    }
    newline = input.indexOf('\n');
  }
});
process.stdin.on('end', () => {
  log('La app de IA cerró la conexión. Adiós.');
  if (listening) httpServer.close();
  process.exit(0);
});

log(`NOXARA MCP ${VERSION} listo.`);
