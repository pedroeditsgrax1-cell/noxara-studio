# Registro de avance (para retomar el trabajo)

Este archivo dice en qué va el trabajo, para retomarlo si se corta (por ejemplo, por el límite de uso).
**Cuando la persona diga «continuar»:** leer este archivo, seguir desde «Siguiente paso» y actualizarlo al terminar cada parte.

## Versión en preparación: 1.2.2
- Rama: `version-1.2.2` · Pull request en borrador: #4 (**no juntar ni publicar** hasta que la persona lo diga).
- Vista previa: https://noxara-studio-git-version-122-rolitoq132.vercel.app

### Hecho
- [x] Cuentas: «Continuar con Google» o «Entrar como invitado» (`src/account/`).
  - Cada cuenta tiene su base en el equipo; la primera se queda con los proyectos de siempre. El invitado se borra al cerrar.
  - Botón propio de Noxara que abre la ventana de Google (sin el recuadro blanco del botón oficial).
  - ID de cliente de Google puesto en `src/config/google.ts` (el secreto NO va en el repo).
  - App de escritorio: inicio de sesión en el navegador con regreso a 127.0.0.1 (`desktop/src/main.cjs`, `preload.cjs`).
- [x] Hojas de la impresora HP DeskJet 2130 al crear un diseño (`src/core/document/sizes.ts`).
- [x] Exportar PNG, JPG y WebP: ya existía. PDF: se deja como estaba (pedido de la persona).
- [x] Páginas de privacidad y condiciones publicadas en `main` (PR #5).
- [x] Google Cloud: app en producción sin verificación de marca (camino rápido, sin logo).
- [x] Probado en la vista previa web: inicio de sesión funciona.

### Las 12 mejoras «Necesarias» (la persona pidió hacerlas todas, con decisiones propias)
Orden de trabajo: 1+10, 12, 2, 11, 3, 4, 5, 6, 8, 9, 7.
- [x] 1. Claude usa imágenes de la Biblioteca (`noxara_listar_imagenes`, `noxara_importar_imagen`, objetos `image` y `frame` con `src`).
- [x] 10. Claude exporta PNG/JPG/WebP, PDF y MP4 (`noxara_exportar_imagen`, `_pdf`, `_video`; guardan en Descargas). Conector 1.2.2 (22 herramientas).
- [x] 12. Copia de seguridad y restaurar (Configuración → Copia de seguridad; `src/project-format/backup.ts`). Restaurar dos veces no duplica.
- [x] 2. Arrastrar imágenes desde otra página web (`src/features/editor/dropped-images.ts`; en escritorio se descargan en `main.cjs`).
- [x] 11. Actualización automática (electron-updater + latest.yml en Releases). Solo funciona desde la 1.2.2 en adelante: la 1.2.1 se actualiza a mano una vez.
- [x] 3. Imprimir varias por hoja (menú ⋯ del editor; `src/core/print/imposition.ts`, `src/features/print/`). Marcas de corte, sangrado automático, reversos intercalados y reflejados.
- [x] 4. Crear en lote (menú ⋯ del editor; `src/core/bulk/merge.ts`, `src/features/bulk/`). {{campo}} en textos; capa de imagen/marco llamada {{imagen}}.
- [x] 5. Plantillas de negocio: categoría «Para vender» con 7 plantillas (`designs-negocio.ts`).
- [x] 6. Contorno de sticker (barra flotante y panel de la imagen; `src/features/sticker/`). Crea una imagen nueva en la Biblioteca; Ctrl+Z regresa.
- [ ] 8. Grabar tu propia voz (micrófono).
- [x] 9. Claude arma videos: noxara_animar_objeto, _ajustar_escena, _agregar_subtitulos, _agregar_musica, _agregar_audio (27 herramientas). La voz por texto llega con la 7.
- [x] 7. Voz automática en español (Piper «ald» es_MX, 63 MB, se descarga con permiso; `src/core/speech/spanish-g2p.ts`, `src/ai/tts*`, panel Música y sonidos; herramienta noxara_agregar_voz, 28 en total). Probar cómo suena: si algún sonido sale mal, ajustar reglas en spanish-g2p.ts.

### Pendiente aparte
- [ ] Probar en la vista previa: cerrar sesión, modo invitado y el aviso de invitado.
- [ ] La app de escritorio solo se puede probar después de publicar la 1.2.2 (abre la web publicada).
- [ ] PR #6 (portada para la verificación de marca de Google): en espera; solo si la persona quiere el logo en la ventana de Google.

### Siguiente paso
Seguir con la primera casilla sin marcar de «Las 12 mejoras». Revisar antes que GitHub (CI) haya pasado en el último commit.
Pruebas puras sin red: `/tmp/.../scratchpad/vt/run.sh src/ruta/archivo.test.ts` (si el scratchpad se borró, solo confiar en CI).

## Cómo se trabaja en este proyecto
- Cada cambio va en una rama y un pull request. La persona da «Merge» desde GitHub.
- Al juntar con `main` un cambio de versión (`package.json`), GitHub publica en Releases el instalador y `noxara.mcpb`.
- Antes de subir: revisar sintaxis; GitHub corre tipos, pruebas, compilación y el instalador.
- Explicarle todo a la persona en español sencillo, paso a paso.
