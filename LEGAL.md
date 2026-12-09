# Aviso legal y método de creación

## Licencia del código

El código de NOXARA STUDIO es software libre bajo la [Licencia Pública General de GNU, versión 3 o posterior](LICENSE) (GPL-3.0-or-later). Todas las piezas de terceros de la tabla de abajo tienen licencias compatibles con ella. Se ofrece **sin ninguna garantía**, como dice la licencia.

## Marcas de otros

Canva, CapCut, Microsoft Word, Excel y PowerPoint, Roblox, Google, Tally, Claude, Windows y Android son marcas de sus respectivos dueños. Noxara las menciona solo para explicar con qué formatos o servicios es compatible (por ejemplo, «abre y guarda archivos de Excel» o «tamaños para Roblox»). No usa sus logotipos ni se presenta como un producto oficial de ninguna de ellas, y no está afiliada a ellas ni cuenta con su respaldo.

## Lo que la gente hace con Noxara

Noxara es una herramienta. Lo que cada persona diseña, sube, imprime o vende es responsabilidad de esa persona: debe usar solo imágenes, personajes, logotipos y fuentes que tenga derecho a usar. Las plantillas, iconos, fondos y tipografías que trae la app son libres y se pueden usar en trabajos comerciales.


**NOXARA STUDIO** es una aplicación original creada con [ClonaKit](https://www.divisualproject.academy), inspirada en las funciones generales de **Canva** y **CapCut**.

No contiene código, textos, imágenes, iconos, sonidos, nombres ni marcas de las apps de referencia. Las apps de referencia son marcas de sus titulares; este proyecto no está afiliado a ellos ni cuenta con su respaldo.

## Cómo se ha creado (método de sala limpia)

1. **Investigación:** no hubo investigación con REA ni análisis de la app de referencia. Se partió del conocimiento general de sus funciones como usuario.
2. **Especificación** (2026-11-06): se escribió una ficha funcional con palabras propias, sin copiar textos, código ni recursos.
3. **Construcción** (2026-11-06): el código se escribió desde cero tomando como única referencia esa ficha, sin acceso a la app de referencia.

## Checklist antes de publicar

- [x] El código se ha escrito desde cero; no se ha copiado código del original (ni de su pseudocódigo o sus scripts).
- [x] No hay textos, imágenes, iconos, sonidos ni tipografías propietarias del original.
- [x] El nombre, el logo y los colores son propios y no se confunden con la app original.
- [x] La app no se presenta como la original ni como oficial.
- [x] No se salta pagos, licencias, logins, DRM ni otras protecciones.
- [x] No recoge datos personales de nadie sin que lo sepa y lo acepte.
- [x] Los datos en bruto de la investigación no se publican.

## Componentes de terceros

| Componente | Licencia |
| --- | --- |
| React, React Router, Vite, Zustand, Tailwind CSS, Vitest, fflate, Fabric.js | MIT |
| idb, Lucide | ISC |
| TypeScript, fake-indexeddb | Apache-2.0 |
| Tipografías Sora e Inter (Fontsource) | OFL-1.1 |
| Tipografías Montserrat, Nunito, Space Grotesk, Oswald, Bebas Neue, Anton, Abril Fatface, Playfair Display, Lora, Pacifico, Lobster, Dancing Script, Caveat y JetBrains Mono (Fontsource) | OFL-1.1 |
| Iconos del panel de elementos: trazados de Lucide copiados en `src/core/elements/icon-data.ts` y, desde la versión 1.2.2, `icon-data-more.ts` (casi 2 000 más, sin logotipos de marcas; script `scripts/generate-more-icons.mjs`) | ISC (© Lucide Icons and Contributors) |
| onnxruntime-web (motor del modo IA; solo se descarga al usarlo) | MIT |
| Piezas internas de onnxruntime-web: protobufjs | BSD-3-Clause |
| Piezas internas de onnxruntime-web: flatbuffers, long | Apache-2.0 |
| Piezas internas de onnxruntime-web: guid-typescript | ISC |
| Piezas internas de onnxruntime-web: platform | MIT |
| mp4-muxer 5.2.2 (empaqueta el video MP4; solo se descarga al exportar MP4) | MIT |
| gifenc 1.0.3 (paleta y codificación del GIF animado; solo se descarga al exportar GIF) | MIT |
| webm-muxer 5.1.4 (empaqueta el video WebM; solo se descarga al exportar WebM) | MIT |
| Modelo LaMa en ONNX (`Carve/LaMa-ONNX`, conversión de big-lama de Samsung Research). **No va dentro de la app:** la persona lo descarga desde Hugging Face tras aceptarlo, o lo carga desde su disco | Apache-2.0 (declarada en los repositorios del modelo y de los pesos) |
| Modelo Swin2SR realworld ×4 en ONNX (`onnx-community/swin2SR-realworld-sr-x4-64-bsrgan-psnr-ONNX`, conversión de `caidas/swin2SR-realworld-sr-x4-64-bsrgan-psnr`, que publica los pesos del repositorio original `mv-lab/swin2sr`). **No va dentro de la app:** se descarga tras aceptarlo o se carga desde el disco | Apache-2.0 (declarada en el repositorio ONNX, en el de los pesos y en el del código original) |
| Modelo IS-Net de uso general en ONNX para quitar fondos (`BritishWerewolf/IS-Net`, archivo idéntico byte a byte al `isnet-general-use.onnx` que publica el proyecto rembg; modelo original de `xuebinqin/DIS`). **No va dentro de la app:** se descarga tras aceptarlo o se carga desde el disco | Pesos y código del modelo: Apache-2.0 (repositorio `xuebinqin/DIS` y ficha del repositorio ONNX). Conversión: rembg, MIT |
| Electron 45.4.1 (solo en la app de escritorio para Windows, carpeta `escritorio/`; no en la web). Incluye Chromium y sus componentes, cuyas licencias van dentro del programa instalado (`LICENSE.electron.txt` y `LICENSES.chromium.html`) | MIT (Electron); Chromium: BSD-3-Clause y las licencias de sus componentes |
| electron-builder 26.18.0 (solo herramienta para crear el instalador; no va dentro del programa) | MIT |
| ExcelJS (leer y guardar hojas .xlsx; solo se descarga al abrir una hoja) | MIT |
| mammoth (leer documentos .docx) | BSD-2-Clause |
| docx (guardar documentos .docx) | MIT |
| PptxGenJS (exportar presentaciones .pptx) y JSZip (lo usa por dentro; se elige su licencia MIT) | MIT |
| Piezas internas de ExcelJS: pako (MIT y Zlib), sax (BlueOak-1.0.0), big-integer (Unlicense), readdir-glob y crc-32 (Apache-2.0) | Las indicadas |
| Capacitor 7 (`@capacitor/core` y `@capacitor/android`, solo en la app de Android) | MIT |
| Tipografías Caveat y las demás de Google Fonts que se descargan al usarlas (`src/fonts/google.ts`) | OFL-1.1 (o Apache-2.0 en algunas; la que declara cada fuente en Google Fonts) |
| Modelo Whisper **base** en ONNX para los subtítulos automáticos, calidad rápida (`onnx-community/whisper-base`, revisión fija `27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c`; conversión de Transformers.js del modelo `openai/whisper-base`). **No va dentro de la app:** se descarga tras aceptarlo o se carga desde el disco | Pesos: Apache-2.0 (ficha de `openai/whisper-base` y del repositorio ONNX). Código original de Whisper (`openai/whisper`): MIT |
| Modelo Whisper **small** en ONNX para los subtítulos automáticos, calidad precisa (`Xenova/whisper-small`, revisión fija `2d67713f236afa48a18992566e7647f6ca848e13`; conversión de Transformers.js de `openai/whisper-small`). **No va dentro de la app:** se descarga tras aceptarlo o se carga desde el disco | Pesos: Apache-2.0 (ficha de `openai/whisper-small` y del repositorio ONNX). Código original: MIT |

**Eliminar objetos y marcas de agua (Etapa 5):** la herramienta es para fotos propias o con autorización. La app pide confirmarlo una vez por proyecto y lo recuerda en el panel. No detecta ni quita marcas de agua por su cuenta, ni incluye plantillas de marcas conocidas: la persona siempre elige la zona a mano. No la uses para retirar marcas de bancos de imágenes ni de contenido de terceros.

**Modelo de relleno (LaMa):** sus pesos se publican con licencia Apache-2.0, que permite el uso comercial. Se entrenó con el conjunto de fotos Places, cuyos términos de uso son de investigación y educación; la licencia de los pesos no lo restringe, pero si vas a usarlo con fines comerciales y tienes dudas, consulta a un abogado.

**Modelo de superresolución (Etapa 6):** igual que el anterior, código y pesos con licencia Apache-2.0. Como casi todos los modelos de superresolución, se entrenó con colecciones de fotos publicadas para investigación (por ejemplo DIV2K); la licencia de los pesos no lo restringe, pero ante un uso comercial con dudas, consulta a un abogado. La ampliación tradicional (vecino más cercano, bilineal, bicúbica y Lanczos) es código propio y no usa ningún modelo.

**Herramientas IA (Etapa 7):**

- **Quitar fondos** usa IS-Net (Apache-2.0; conversión de rembg, MIT). Se entrenó con colecciones de fotos publicadas para investigación (DIS5K y otras); la licencia de los pesos no lo restringe, pero ante un uso comercial con dudas, consulta a un abogado. El refinado de bordes es código propio (proyección por color, sin modelo). Se descartaron RMBG-1.4 y RMBG-2.0 por su licencia no comercial, la copia de IS-Net de `onnx-community` porque declara AGPL-3.0 (distinta de la del original) y BiRefNet_lite (MIT) porque no corre en una gráfica integrada.
- **Expandir imagen** reutiliza LaMa (Apache-2.0) o el relleno clásico propio; no añade modelos.
- **Restauración y mejora de calidad** reutilizan Swin2SR (Apache-2.0); no añaden modelos.
- **Imágenes desde texto, variaciones, elementos gráficos, asistencia de composición y sugerencias de diseño no están disponibles:** no se encontró un modelo que corra en el navegador de un equipo modesto con una licencia clara para uso comercial. La app lo dice así y no simula resultados. No se usa ningún servicio externo de pago.

**Documentos y presentaciones (Etapa 8):** sin dependencias nuevas. El PDF lo escribe código propio (`src/core/pdf/write.ts`, sin librerías de terceros); el ZIP de imágenes usa fflate (MIT, ya incluida). Las transiciones, el modo presentación y «Mis plantillas» son código propio. Las plantillas que guarda la persona son suyas y solo viven en su computadora; las plantillas incluidas no cambian. Para probar los PDF se usó pdf.js (`pdfjs-dist`, Apache-2.0) **solo en la carpeta de pruebas**: no va dentro de la app.

**Animación y video (Etapa 9):** los efectos, las curvas, los fotogramas clave, la línea de tiempo, la mezcla de audio y la composición de los fotogramas son código propio. El video MP4 lo codifica el propio navegador (WebCodecs, H.264 y AAC u Opus): la app no incluye ningún códec. Para empaquetarlo se usa **mp4-muxer** (MIT); se prefirió a su sucesor, Mediabunny, porque este tiene licencia MPL-2.0 (copyleft débil por archivo) y aquí solo hace falta empaquetar. El GIF usa **gifenc** (MIT). Los videos y audios que importe la persona son suyos: debe tener derecho a usarlos, sobre todo si publica el resultado. La app no trae música ni sonidos de terceros (la música y los efectos del bloque 7 los crea la propia app).

**Exportación avanzada (Etapa 10):** JPG y WebP los codifica el propio navegador; el SVG, las medidas, el peso estimado y la transformación de trazados son código propio. El WebM (VP9, AV1 o VP8 con Opus) también lo codifica el navegador y lo empaqueta **webm-muxer** (MIT, del mismo autor que mp4-muxer; igual que con el MP4, se prefirió a Mediabunny por su licencia MPL-2.0). Al exportar a SVG se incluyen dentro del archivo las tipografías usadas: las incluidas en la app tienen licencia OFL-1.1, que permite incrustarlas; las que importe la persona solo se incluyen si su archivo lo permite (`OS/2.fsType`), y si no, el diálogo lo avisa. Para medir la accesibilidad y el rendimiento no se añadió ninguna herramienta de terceros a la app.

**Mejora, bloque 1 (Borrador y menú del clic derecho):** sin dependencias nuevas. El Borrador (zona de color, trazo que se ajusta al borde, capa de lo borrado) y el menú del clic derecho (posiciones, voltear, teclado) son código propio. «Todo el fondo (IA)» del Borrador reutiliza IS-Net (ver arriba). Los iconos del menú son de Lucide (ISC, ya incluida). El Borrador sirve para cualquier foto tuya, pero no lo uses para quitar marcas de agua de bancos de imágenes ni de contenido de terceros: la misma regla que «Eliminar objetos».

**Mejora, bloque 2 (edición de video por pistas):** sin dependencias nuevas. Las pistas, los clips (cortar, recortar, mover, duplicar, borrar con o sin hueco), el imán, la velocidad, el sentido inverso, el fotograma congelado, las transiciones entre clips, el encuadre (incluido el fondo desenfocado), el croma, los subtítulos (lectura y escritura de `.srt`) y la mezcla de audio con velocidad son código propio; los ajustes y filtros de cada clip reutilizan el procesado de fotos propio de la Etapa 4. La interfaz, sus textos y su distribución son propios; los iconos son de Lucide (ISC, ya incluida). **Subtítulos automáticos:** en este bloque no estaban disponibles; llegaron en el bloque 7 (ver abajo). Los videos, audios y archivos `.srt` que importe la persona son suyos: debe tener derecho a usarlos.

**Mejora, bloque 3 (logo vectorial y pulido de la interfaz):** sin dependencias nuevas. El logo SVG (`public/marca/*.svg`, `src/brand/`) se redibujó a mano, trazado a trazado, a partir del logo propio de la persona (`public/marca/logo-noxara.png`, que no se modificó): ni la N ni las letras de NOXARA y STUDIO usan una tipografía de terceros; son trazados propios. Los PNG del icono de la pestaña (`favicon-32.png`, `apple-touch-icon.png`) salen de esos SVG. El logo, el nombre y el eslogan son la identidad de la persona; si los registras como marca o los usas comercialmente, consulta con un profesional. La supresión del reflejo verde del croma y el resto del pulido son código propio.

**Mejora, bloque 4 (correcciones tras la prueba de usuario):** sin dependencias nuevas. Las medidas seguras, «Traer a la página», las etiquetas con el nombre de los iconos, la hoja inferior del celular, el doble toque, las zonas seguras, el peso estimado del video por muestra y lo demás son código propio. Las **zonas seguras** son medidas propias, aproximadas y prudentes de dónde suelen tapar las apps de redes sociales: no copian la interfaz de ninguna app y pueden no coincidir exactamente con cada una.

**Mejora, bloque 5 (herramientas para redes):** sin dependencias nuevas. Las **35 plantillas nuevas** (publicaciones cuadradas y 4:5, historias, carruseles, portadas de video, anuncios, frases y videos con texto animado) son diseños y textos originales hechos para esta app con formas, degradados y las tipografías libres ya incluidas (OFL-1.1); no llevan fotos ni ilustraciones de terceros (los huecos para fotos son marcos vacíos) ni nombres de marcas reales, y sus textos de ejemplo son inventados. Los estilos de subtítulo, los títulos animados, la barra flotante, el kit de marca, las miniaturas de fotogramas y la onda, los filtros con miniatura, «Usar como fondo», «Reemplazar imagen» y «Cambiar de formato» son código propio. Los **logos del kit de marca** son de la persona: la app recuerda que deben ser suyos o con permiso. **Subtítulos automáticos:** ver bloque 7.

**Mejora, bloque 6 (tono natural y app instalable):** sin dependencias nuevas. El estiramiento del tiempo que conserva el tono (método de solapar y sumar con búsqueda de forma de onda, `src/core/animation/stretch.ts`) es código propio escrito a partir de la descripción general del método, sin copiar ninguna implementación. El service worker (`src/pwa/sw-plantilla.js`), su registro, el aviso de versión nueva y el botón «Instalar app» son código propio; no se usaron Workbox ni `vite-plugin-pwa`. Los iconos de la app instalable (`public/marca/icono-*.png`) salen del icono propio `icono-app.svg` (`logo-noxara.png` no se modificó). El service worker solo guarda archivos de la propia app: no toca los modelos de IA (que se descargan de Hugging Face con su licencia, ver arriba) ni los proyectos.

**Mejora, bloque 7 (video profesional):** sin dependencias nuevas. **La música y los efectos de sonido** los genera la propia app con código propio (`src/core/audio/`: osciladores, ruido, filtros, cuerda pulsada, reverberación y composición de acordes, ritmos y melodías por reglas); no contienen grabaciones, muestras ni melodías de terceros, así que lo que crea la persona es suyo y puede publicarlo. La detección de golpes, el ducking, los efectos de video y sus píxeles, las transiciones nuevas, los movimientos listos, los momentos recomendados y la decodificación de Whisper (espectrograma mel, FFT, reglas de marcas de tiempo y lectura de los tokens) son código propio; para ejecutar el modelo se reutiliza onnxruntime-web (MIT, ya incluida). Se valoró **Transformers.js** (Apache-2.0) y se descartó porque traía otra copia de onnxruntime y dependencias nativas (`sharp`, `onnxruntime-node`). **Subtítulos automáticos:** Whisper (OpenAI, 2022) se publica con código MIT y pesos Apache-2.0; las conversiones a ONNX usadas declaran la misma licencia (para «small» se eligió la copia de `Xenova`, que la declara; la de `onnx-community` no la indica). Whisper se entrenó con unas 680 000 horas de audio de internet; puede equivocarse y la app pide revisar los subtítulos. Los tiempos por palabra del estilo «resaltar la palabra» son aproximados (se reparten dentro de cada frase). El audio que se transcribe nunca sale del equipo. Los videos y audios que importe la persona siguen siendo su responsabilidad.

**Mejora, bloque 8 (asistente y buzón):** sin dependencias nuevas. La ayuda del asistente (artículos, recorridos y sugerencias, en `src/assistant/`), su buscador (`src/core/assistant/search.ts`) y los recorridos guiados son código y textos propios, escritos para esta app. **No se incluye ningún modelo de lenguaje:** se revisaron modelos pequeños con licencia libre (SmolLM2 y Granite 4.0, Apache-2.0) y no se incorporaron (ver CONSTRUCCION.md); las copias en ONNX de Qwen2.5 se descartaron además porque su ficha no declara licencia.

**Privacidad del buzón de quejas y sugerencias.** Es la única función que envía datos fuera del equipo, y solo cuando la persona pulsa **Enviar**. Se envían el tipo de mensaje, el texto, el correo si la persona lo escribe (es opcional y sirve solo para responderle) y una línea con la versión de la app, el modo (web, app instalada o app de Windows), el navegador y el sistema operativo; todo se muestra antes de enviar. No se envían proyectos, archivos, imágenes ni lo que haya en pantalla, ni identificadores del equipo. Los mensajes llegan a un **formulario de Google** de la persona autora: al enviarlo se aplica también la política de privacidad de Google. Si no hay conexión, el mensaje se guarda en el navegador de la persona hasta que se envía y después se borra. Quien escribe en el buzón no debe incluir datos personales de otras personas.

Las ilustraciones, stickers, figuras decorativas, marcos, patrones y texturas se dibujaron para esta app con trazados propios (`src/core/elements/` y `src/core/document/patterns.ts`). No vienen de ninguna otra plataforma.

Las fuentes que importe la persona son suyas: la app avisa de que debe tener derecho a usarlas y no incluye en el `.noxara` las que su archivo marca como no incrustables.

## Licencia

Autor: **rolitoq132** y quienes colaboren en el repositorio.

GPL-3.0-or-later desde la versión 1.2.4 (ver arriba y el archivo [LICENSE](LICENSE)).

_Esto no es asesoramiento jurídico. Si vas a usar la app con fines comerciales o tienes dudas, consulta con un profesional._

**Versión 1.2.2 («Más o menos necesarias»):** sin dependencias nuevas.
- «Más fuentes»: más de 100 tipografías de Google Fonts (licencias SIL OFL 1.1 o Apache 2.0, permiten uso comercial). No van dentro de la app: se descargan de fonts.googleapis.com / fonts.gstatic.com solo cuando la persona elige una, así que Google recibe esa petición (dirección IP), como en cualquier página que usa Google Fonts.
- «Más iconos»: Lucide (ISC), ver arriba. Sin logotipos de marcas.
- Código QR: codificador propio (norma ISO/IEC 18004), sin librerías. «QR Code» es marca registrada de DENSO WAVE.
- Dibujo a mano libre, degradados circulares, listas, copiar estilo, cuentagotas (API EyeDropper del navegador), imprimir directo, fondos generados y mockups: código propio.
