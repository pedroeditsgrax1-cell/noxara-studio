// Puente mínimo entre la web y la app de escritorio (versión 1.2.2): iniciar sesión con Google y
// descargar una imagen arrastrada desde una página web; desde la 1.2.5, la ventana de actualización. La web no recibe acceso a nada más del equipo.
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('noxaraEscritorio', {
  iniciarSesionGoogle: (clientId) => ipcRenderer.invoke('noxara:google', String(clientId)),
  descargarImagen: (url) => ipcRenderer.invoke('noxara:descargar-imagen', String(url)),
  // Versión 1.2.2: abrir un .noxara con doble clic.
  tomarArchivoAbierto: () => ipcRenderer.invoke('noxara:archivo-abierto'),
  alAbrirArchivo: (listener) => {
    const handler = () => listener();
    ipcRenderer.on('noxara:archivo-nuevo', handler);
    return () => ipcRenderer.removeListener('noxara:archivo-nuevo', handler);
  },
  // Versión 1.2.5: la ventana «Hay una nueva actualización» de Noxara.
  versionApp: () => ipcRenderer.invoke('noxara:version-app'),
  alHaberActualizacion: (listener) => {
    const handler = (_event, info) => listener({ version: String(info && info.version), lista: Boolean(info && info.lista) });
    ipcRenderer.on('noxara:actualizacion', handler);
    return () => ipcRenderer.removeListener('noxara:actualizacion', handler);
  },
  actualizarAhora: () => ipcRenderer.invoke('noxara:actualizar-ahora'),
  buscarActualizacion: () => ipcRenderer.invoke('noxara:buscar-actualizacion'),
  // Versión 1.2.5: permiso de Drive para la copia de seguridad.
  permisoDrive: (clientId) => ipcRenderer.invoke('noxara:google-drive', String(clientId)),
});
