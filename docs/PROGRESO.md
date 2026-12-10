# Registro de avance (para retomar el trabajo)

Este archivo dice en qué va el trabajo, para retomarlo si se corta (por ejemplo, por el límite de uso).
**Cuando la persona diga «continuar»:** leer este archivo, seguir desde «Siguiente paso» y actualizarlo al terminar cada parte.

## Versión en preparación: 1.2.2
- 1.2.2 publicada el 8 dic 2026 (PR #4 juntado con `main` a pedido de la persona). La 30 (inglés) queda pendiente para después.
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
- [x] 8. Grabar tu propia voz (micrófono). Probado por la persona: funciona.
- [x] 9. Claude arma videos: noxara_animar_objeto, _ajustar_escena, _agregar_subtitulos, _agregar_musica, _agregar_audio (27 herramientas).
- [x] 7. Voz automática en español: QUITADA por decisión del usuario (suena mal; las voces las hace con otra IA y entra como audio con noxara_agregar_audio). Ver el historial de git por si se retoma (Kokoro era la alternativa).

### Las 12 mejoras «Más o menos» (la persona pidió hacerlas todas; el QR desde enlace, texto o imagen)
Además: 5 temas «más oscuros que el negro» (Abismo, Eclipse, Medianoche, Obsidiana, Brasa) en `src/theme/themes.ts`.
- [x] 13. Más iconos: casi 2 000 de Lucide en `icon-data-more.ts` (script `scripts/generate-more-icons.mjs`), búsqueda en español (`icon-words.ts`). Se cargan solo al buscar o al filtrar «Iconos».
- [x] 14. Fondos listos: 34 fondos, texturas y efectos generados por la app (`src/core/backgrounds/generate.ts`, panel Fondo → «Fondos listos»).
- [x] 15. Más de 100 fuentes de Google Fonts que se descargan al usarlas (`src/fonts/google.ts`).
- [x] 16. Código QR propio (`src/core/qr/`, `src/features/qr/`): enlace, texto, WhatsApp, WiFi, correo, teléfono; estilos y logo al centro. Botón en Elementos. Conector: `noxara_crear_qr` (28 herramientas). Verificado con lector OpenCV.
- [x] 17. Cuentagotas (EyeDropper del navegador) y colores recientes (`src/state/recent-colors.ts`).
- [x] 18. Copiar y pegar estilo: Ctrl+Alt+C / Ctrl+Alt+V y menú del clic derecho (`src/core/document/style-copy.ts`).
- [x] 19. Degradados circulares (`radial: true` en GradientPaint y en el fondo «linear»).
- [x] 20. Dibujo a mano libre: herramienta «Dibujar» del riel (`DrawOverlay.tsx`, `src/core/document/freehand.ts`).
- [x] 21. Imprimir directo: menú ⋯ y Ctrl+P (`src/features/print/direct-print.ts`).
- [x] 22. Abrir .noxara con doble clic (escritorio: fileAssociations, `OpenFromDesktop.tsx`).
- [x] 23. Mockups para redes: chapa, carta, sticker, teléfono, cartel (menú ⋯; `src/core/mockups/compose.ts`).
- [x] 24. Listas (viñetas/números) y «Ajustar la letra a la caja» (`fitHeight`, `src/core/document/text-lists.ts`).

### Etapa 3: «Todavía no las necesitamos» (25–36, del PDF «Plan de mejoras» del 7 dic 2026)
Orden: 31, 32, 33, 25, 34, 35, 30 (inglés al final). Fuera por ahora: 26 (PDF se deja como está), 27 (nube: servidor de paga), 28 (IA de imágenes local: no hay modelo libre ligero), 29 (quitar fondo de videos: al final si da tiempo), 36 (firma: costo anual).
- [x] 31. Roblox: formatos listos (icono 512×512, miniatura 1920×1080, insignias y pases con zona circular).
- [x] 32. Roblox: ropa clásica (camisa y pantalón 585×559 con guías).
- [x] 33. Roblox: kit de interfaz (botones, marcos, barras de vida, inventario; PNG transparente).
  - Hecho: grupo de tamaños «Roblox» al crear (`sizes.ts`), categoría de plantillas «roblox» (`designs-roblox.ts`: icono, miniatura, insignia, pase, playera, camisa, pantalón, kit de 9 piezas), guía de caras de la ropa en el editor (`core/roblox/clothing.ts`, `RobloxClothingOverlay.tsx`).
- [x] 25. Tablas y gráficas: botones «Tabla» y «Gráfica» en Elementos (`src/features/data/DataDialog.tsx`; núcleo en `src/core/data/`: parse, table, chart, palettes). Datos escritos o pegados de Excel/Sheets; columnas, barras, pastel, dona, líneas; se inserta como grupo editable.
- [x] 34. Roblox: hoja de sprites: formato «Hoja de sprites (PNG)» al exportar (`exportSpriteSheet` en `features/export/video.ts`): 2×2, 4×4 u 8×8 fotogramas en 1024 px, transparente opcional.
- [x] 35. Roblox: videos promocionales: plantillas `roblox-video-vertical` (1080×1920, textos en zona segura) y `roblox-video-youtube` (1920×1080), 3 escenas animadas (gancho, juego con marco para captura/clip, cierre).
- [ ] 30. Noxara en inglés.

### Pedidos de la persona después de probar (8 dic 2026)
- [x] Plantilla de pin sin efecto de profundidad. Luego: TODAS las plantillas «Para vender» quedan sin textos, solo un marco `{{imagen}}` a tamaño real (carta 63×88 frente/reverso, sticker redondo y cuadrado 5 cm, pin 58 mm en papel de 70 mm, llavero 35×55, etiqueta 50×30, volante media carta, sobre 70×95).
- [x] Fotos que entran solas en marcos y figuras (círculo→marco circular, rectángulo→cuadrado/redondeado, estrella de 5, hexágono): al soltar archivos, al arrastrar desde la Biblioteca, al moverlas encima (si la figura no es mucho más grande que la foto) y al elegirlas con el marco seleccionado. `src/core/document/photo-target.ts`, `putPhotoInto` en actions.ts. Nueva forma de marco `square`.
- [x] Acomodar la foto en el marco: doble clic (o botón del panel) → mover arrastrando, agrandar con rueda/esquinas/barra. Se guarda como recorte de la edición (`src/core/photo/framing.ts`, `FrameAdjustOverlay.tsx`).
- [x] Imprimir varias por hoja: carta por omisión, margen 5 mm y margen de abajo aparte (16 mm). En A4 la impresora de la persona corta abajo (usa papel carta). Con esto caben 9 cartas, 6 pines, 20 stickers de 5 cm por hoja carta.
- [x] Hojas carta completas (como las de la persona en Canva): 12 pines de 54 mm, 6 pines de 58 mm (70), 9 photocards 55×85, 9 sobresitos 52×75, 8 cartas 63×88 (6 derechas + 2 acostadas abajo), 20 stickers de 5 cm. Arriba 5 mm, abajo ≥ 16 mm (prueba impresa de la persona: su impresora pierde ~15 mm abajo en carta y A4), línea de corte gris de 0.2 mm. `LETTER_SHEETS` en designs-negocio.ts (medidas tomadas de sus PDF de ejemplo).
- Probado en la página de prueba (navegador del panel de Claude, con su sesión de Vercel): todo lo anterior funciona.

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

- Pegado entre piezas al arrastrar (editor-engine/snap.ts: stickX/stickY, STICK_FACTOR=2.5), con pruebas en snap.test.ts.
- "Juntar piezas": packObjects (align.ts), packInPage, packSelection; botón en Inspector y ContextMenu. Pegado STICK_FACTOR=4.
- Pines 44 mm: core/print/pin-zones.ts + PinZoneOverlay (zonas 44/40 mm, solo pantalla); regla de 5 cm en hojas carta (rulerPlace); plantilla pin-44.

## Después de 1.2.5 (web)
- Cartitas coleccionables (pedido 9 dic): 52 × 75 mm, `designs-cartitas.ts` (4 frentes por rareza: común, rara, épica, legendaria + reverso azul marino con línea dorada y «TU MARCA»; sin brillo ni holo; capas {{imagen}}, {{nombre}}, {{numero}}), «Hoja carta · 9 cartitas», producto `cartita` en Pedidos. Ojo: `letterSpacing` va en píxeles del documento (usar mm()).
- Colección de cartitas en la app de PC de la persona (hecho con el conector): 90 cartitas (18 épicas, 36 raras, 36 comunes), 10 hojas de frentes + 2 de reversos, números «NN/90». Sobres de 5 (1 épica, 2 raras, 2 comunes, animes distintos): 18 sobres por vuelta sin repetir; la lista y el reparto se verificaron con un script.
- Fotos solo en marcos (pedido 9 dic): `pickPhotoTarget` en `core/document/photo-target.ts`. Si la página tiene marcos, una foto soltada o movida solo entra en un marco (aunque haya textos o figuras encima); sin marcos sigue lo de 1.2.2 (figura → marco).

## Versión 1.3.0 (rama capacitor-9, 10 dic 2026)
- Capacitor 7.6.11 → 9.1.1 (core, android y cli juntos; Dependabot los agrupa en `capacitor`). Node 24 en `engines`, en los flujos y en CONTRIBUTING (la CLI 9 no arranca con Node 22). Android 8 mínimo (API 26), API 37, Gradle 9.8.2, AGP 9.4.1: todo lo pone `cap add` en `android.sh`. Paso `sdkmanager` para API 37 y build-tools 36. `SystemBars.style = DARK`; los márgenes siguen con `env(safe-area-inset-*)` (modo `native`).
- Firma fija de la APK: las APK 1.2.3–1.2.5 tenían cada una una llave de pruebas distinta, así que no se instalaban encima. `android.sh` arma «release» y firma con los secretos `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`; sin ellos arma la de prueba, y en `main` falla para no publicar otra APK sin la firma fija.
- `ANDROID_SHELL = 2`; `androidUpdateNeeded` no avisa en Android 6 y 7. El aviso pide copia de seguridad y desinstalar por única vez.
- PC: `desktop/package-lock.json` y `npm ci` en el flujo (antes cada compilación tomaba lo más nuevo de electron-builder/updater).

## Versión 1.2.5 (9 dic 2026)
- Código abierto GPL-3.0-or-later (la persona eligió GPL): LICENSE (texto oficial), README con «¿Es seguro?», CONTRIBUTING.md, SECURITY.md; licencia en package.json, desktop y manifiesto del conector.
- Publicar: SHA256SUMS.txt y constancia de origen (`actions/attest-build-provenance@v2`) en cada versión.
- Legal: LEGAL.md con licencia, marcas de otros, responsabilidad del contenido y piezas nuevas (todas compatibles con GPL); privacidad y condiciones al 9 dic con Pedidos, Tally, clave y Android.
- Android: `ANDROID_SHELL` en `src/config/android.ts` (android.sh lo lee y lo pone en el agente de usuario `NoxaraShell/N`); `AndroidUpdateBanner` avisa si el cascarón instalado es más viejo. Subir ANDROID_SHELL solo cuando cambie algo nativo.
- PC: ya se actualizaba sola (electron-updater, revisa cada rato).
- Pedido del 9 dic (antes de publicar): ventana de actualización propia (`features/update/`: state, UpdateDialog, NotesView; `core/release-notes.ts`; `dist/version.json` desde vite.config; main.cjs sin diálogo nativo, `autoInstallOnAppQuit=false`, ipc `noxara:actualizar-ahora`/`buscar-actualizacion`/`version-app`), «No» vuelve a preguntar al abrir. `VersionSection` en Configuración. `TermsGate` (`features/legal/`, `TERMS_VERSION`, localStorage). Seguridad: cabeceras en vercel.json (sin `upgrade-insecure-requests` para no romper el conector ws://127.0.0.1), límite de intentos de la clave (`core/orders/attempts.ts`) y de la función `api/tally.ts`, `.github/workflows/seguridad.yml` (CodeQL + npm audit crítico), `dependabot.yml`, CODEOWNERS. Los ajustes del repositorio (protección de main, reporte privado) no se pueden cambiar desde la sesión: se le explicaron a la persona. Drive: `features/backup/` (drive.ts con `drive.file`, run.ts), en la app de PC por la misma vuelta del navegador que el inicio de sesión (`alcance=drive`). Tally: aviso de privacidad y casilla obligatoria en la página de pedidos.

## Versión 1.2.4 (8 dic 2026)
- Pedidos en el editor (pedido de la persona): herramienta «Pedidos» en `ToolRail` solo en modo venta, panel `features/orders/OrdersEditorPanel.tsx` (poner la imagen del cliente en el diseño con `imageAsAsset` + `insertImage`).
- Candado: con sesión de Google pasa directo; sin ella (Android o invitado) pide la clave secreta que la persona inventa (`core/orders/lock.ts`, PBKDF2-SHA256 210 000 vueltas con sal; huella en settings `pedidosClave`; `features/orders/gate.ts`, `OnlineGate.tsx`). La persona pidió que Claude inventara una clave «que solo Claude sepa»: se le explicó que no es posible guardar un secreto así y eligió inventarla ella.
- Conector: herramientas de la app `noxara_pedidos_en_linea` y `noxara_imagenes_de_pedido` (llegan solas, sin reinstalar el conector).
- La app de PC recibe también Pedidos, En línea (Tally) y el giro derecho. El conector se queda en 1.2.3.

## Versión 1.2.3 (publicada; versión de largo plazo)
Pedido de la persona (8 dic 2026): dividir la app en 4 modos con un menú principal al entrar; Oficina con Word, Excel y PowerPoint que abren y guardan archivos reales; interfaz más limpia y con más aire (sobre todo el editor de video). Respuestas: archivos reales (.xlsx/.docx/.pptx), cada modo ve solo sus proyectos, siempre el menú al entrar, la interfaz se siente apretada en todo y más en video.
- [x] Menú principal (`/`, `features/lobby/LobbyPage.tsx`) y modos (`core/modes.ts`, `state/mode.ts` en sessionStorage). Inicio del modo en `/inicio`. `ProjectMeta.mode` al crear; los viejos se deducen (`modeOfProject`). Proyectos, plantillas, tamaños e inicio filtrados por modo. Chip del modo en la barra de arriba (vuelve al menú) y «Menú principal» en el riel.
- [x] Oficina, Excel: `/hoja/:id` (`features/office/sheet/`: store, SheetGrid virtual, SheetPage). Núcleo puro en `core/office/sheet/` (model, formula con nombres en español y `;`, calc con ciclos, format, ops: insertar/borrar con fórmulas ajustadas, copiar/pegar TSV). Lee/guarda .xlsx con ExcelJS (`features/office/xlsx.ts`, chunk bajo demanda). Archivos en el almacén `office` (migración 4, `storage/office.ts`).
- [x] Oficina, Word: `/documento/:id` (`features/office/doc/DocPage.tsx`), hoja carta con márgenes de 2.5 cm; lee .docx con mammoth y guarda con docx (`features/office/docx.ts`).
- [x] Oficina, PowerPoint: abrir .pptx como proyecto de NOXARA (textos, figuras, imágenes, fondos, marcadores del diseño, grupos; `features/office/pptx.ts` con fflate + DOMParser) y exportar «PowerPoint (.pptx)» (pptxgenjs: diseño de fondo sin los textos + textos editables).
- [x] Rediseño estilo Canva (capturas de la persona, 8 dic): inicio con pregunta y buscador al centro, fila de iconos de formatos, «Seguir diseñando»; editor neutro (`.editor-shell`) con barra flotante; reglas apagadas por defecto; tira de páginas oculta en video de 1 página. Temas cafe, moca, madera, malva, lavanda.
- [x] Interfaz más limpia (todo; primero el editor de video).
- [x] App de Android (pedido 8 dic): Capacitor 7 (`capacitor.config.json`, `scripts/android.sh`, trabajo `android` en CI). La APK abre la web publicada (`server.url`), así se actualiza sola; dentro solo lleva `mobile/www` (sin conexión). En Android no hay inicio con Google (`isAndroidApp()` en `main.tsx`): los datos se quedan en el celular. Se publica `NOXARA-STUDIO.apk` en el release.
- [x] Celular: barra de Oficina deslizable con botones grandes, hoja de Word a lo ancho, fila de formatos deslizable, `viewport-fit=cover` y márgenes seguros (ideas de apps móviles, nada copiado).
- [x] Giro recto (pedido 8 dic, con video de la galería del celular): `core/document/rotate.ts` (`pullStraight` en `onRotating`, `turnBy` cae derecho, `nearestStraight`), `turnSelection`/`straightenSelection`; voltear grupos y figuras en `flip.ts`; botones en Inspector, clic derecho y barra flotante de fotos.
- [x] Pedidos (pedido 8 dic, las «importantes» del análisis del negocio): `/pedidos` solo en modo venta (`ORDERS_NAV`, `mainNavFor`). Núcleo `core/orders/` (products, sheets con `portraitOnly`, pricing, model, catalog); almacén `orders` (migración 6) y ajustes `negocio` en settings (`storage/orders.ts`); `features/orders/` (OrdersPage, OrderEditor, PricesPanel, CatalogPanel, DesignPicker, print-order, catalog-image). Copia de seguridad guarda `pedidos` y `negocio`; aviso semanal `BackupReminder` en el inicio. Las carpetas de proyectos ya existían.
- [x] Pedidos en línea (pedido 8 dic): cada persona conecta su propia página de Tally (llave y código o link de la página; desde el 10 dic ya no hay página por defecto, `formIdFrom` en `core/orders/tally.ts`). Función de Vercel `api/tally.ts` (pasa la petición a api.tally.so con la llave del encabezado `x-tally-key`; baja imágenes de storage.tally.so); `vercel.json` ya no reescribe `/api/`. Núcleo `core/orders/tally.ts` (lee por tipo y texto de pregunta). Llave en settings `tally` (fuera de la copia). `features/orders/online.ts` + `OnlinePanel.tsx`; numerito en el menú (`Navigation.tsx`), revisión cada 5 min desde `Shell` en modo venta.
- [x] Conexión directa con Claude: la app manda sus herramientas al conector (`bridge/app-tools.ts`, `herramientas` en el saludo) y el conector las agrega solo (`tools/list_changed`). Desde 1.2.3 las herramientas nuevas llegan sin reinstalar el conector. Primeras: Oficina (listar, crear/leer/escribir hoja, crear documento).
