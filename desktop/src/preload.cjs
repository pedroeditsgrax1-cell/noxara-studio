// Puente mínimo entre la web y la app de escritorio (versión 1.2.2): iniciar sesión con Google y
// descargar una imagen arrastrada desde una página web. La web no recibe acceso a nada más del equipo.
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('noxaraEscritorio', {
  iniciarSesionGoogle: (clientId) => ipcRenderer.invoke('noxara:google', String(clientId)),
  descargarImagen: (url) => ipcRenderer.invoke('noxara:descargar-imagen', String(url)),
});
