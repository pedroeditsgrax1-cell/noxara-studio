# NOXARA STUDIO para Windows

La app de escritorio es la misma web (carpeta `dist/`) dentro de una ventana de Electron.
Sirve la web con el protocolo propio `app://noxara/`, así funcionan IndexedDB, Workers, WASM y WebGPU.

**No cambies** `appId` (`studio.noxara.app`), `productName` (`NOXARA STUDIO`), el protocolo `app`
ni el host `noxara`: de ellos dependen la carpeta de datos y los proyectos guardados de quien ya la instaló.

## Hacer el instalador
Lo hace GitHub solo (`.github/workflows/publicar.yml`) cada vez que cambia la versión en `main`.
A mano, en Windows:
```
npm ci && npm run build          # en la carpeta principal
cd desktop
npm install
npm run instalador               # deja desktop/salida/NOXARA-STUDIO-Setup.exe
```
Para probarla sin instalar: `npm start` dentro de `desktop/`.
