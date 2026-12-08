// Puente mínimo entre la web y la app de escritorio (versión 1.2.2). Solo expone iniciar sesión
// con Google; la web no recibe acceso a nada más del equipo.
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('noxaraEscritorio', {
  iniciarSesionGoogle: (clientId) => ipcRenderer.invoke('noxara:google', String(clientId)),
});
