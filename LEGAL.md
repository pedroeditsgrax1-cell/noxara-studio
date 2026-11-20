# Aviso legal y método de creación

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
| Iconos del panel de elementos: trazados de Lucide copiados en `src/core/elements/icon-data.ts` | ISC |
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

**Eliminar objetos y marcas de agua (Etapa 5):** la herramienta es para fotos propias o con autorización. La app pide confirmarlo una vez por proyecto y lo recuerda en el panel. No detecta ni quita marcas de agua por su cuenta, ni incluye plantillas de marcas conocidas: la persona siempre elige la zona a mano. No la uses para retirar marcas de bancos de imágenes ni de contenido de terceros.

**Modelo de relleno (LaMa):** sus pesos se publican con licencia Apache-2.0, que permite el uso comercial. Se entrenó con el conjunto de fotos Places, cuyos términos de uso son de investigación y educación; la licencia de los pesos no lo restringe, pero si vas a usarlo con fines comerciales y tienes dudas, consulta a un abogado.

**Modelo de superresolución (Etapa 6):** igual que el anterior, código y pesos con licencia Apache-2.0. Como casi todos los modelos de superresolución, se entrenó con colecciones de fotos publicadas para investigación (por ejemplo DIV2K); la licencia de los pesos no lo restringe, pero ante un uso comercial con dudas, consulta a un abogado. La ampliación tradicional (vecino más cercano, bilineal, bicúbica y Lanczos) es código propio y no usa ningún modelo.

**Herramientas IA (Etapa 7):**

- **Quitar fondos** usa IS-Net (Apache-2.0; conversión de rembg, MIT). Se entrenó con colecciones de fotos publicadas para investigación (DIS5K y otras); la licencia de los pesos no lo restringe, pero ante un uso comercial con dudas, consulta a un abogado. El refinado de bordes es código propio (proyección por color, sin modelo). Se descartaron RMBG-1.4 y RMBG-2.0 por su licencia no comercial, la copia de IS-Net de `onnx-community` porque declara AGPL-3.0 (distinta de la del original) y BiRefNet_lite (MIT) porque no corre en una gráfica integrada.
- **Expandir imagen** reutiliza LaMa (Apache-2.0) o el relleno clásico propio; no añade modelos.
- **Restauración y mejora de calidad** reutilizan Swin2SR (Apache-2.0); no añaden modelos.
- **Imágenes desde texto, variaciones, elementos gráficos, asistencia de composición y sugerencias de diseño no están disponibles:** no se encontró un modelo que corra en el navegador de un equipo modesto con una licencia clara para uso comercial. La app lo dice así y no simula resultados. No se usa ningún servicio externo de pago.

**Documentos y presentaciones (Etapa 8):** sin dependencias nuevas. El PDF lo escribe código propio (`src/core/pdf/write.ts`, sin librerías de terceros); el ZIP de imágenes usa fflate (MIT, ya incluida). Las transiciones, el modo presentación y «Mis plantillas» son código propio. Las plantillas que guarda la persona son suyas y solo viven en su computadora; las plantillas incluidas no cambian. Para probar los PDF se usó pdf.js (`pdfjs-dist`, Apache-2.0) **solo en la carpeta de pruebas**: no va dentro de la app.

**Animación y video (Etapa 9):** los efectos, las curvas, los fotogramas clave, la línea de tiempo, la mezcla de audio y la composición de los fotogramas son código propio. El video MP4 lo codifica el propio navegador (WebCodecs, H.264 y AAC u Opus): la app no incluye ningún códec. Para empaquetarlo se usa **mp4-muxer** (MIT); se prefirió a su sucesor, Mediabunny, porque este tiene licencia MPL-2.0 (copyleft débil por archivo) y aquí solo hace falta empaquetar. El GIF usa **gifenc** (MIT). Los videos y audios que importe la persona son suyos: debe tener derecho a usarlos, sobre todo si publica el resultado. La app no trae música ni sonidos de terceros.

**Exportación avanzada (Etapa 10):** JPG y WebP los codifica el propio navegador; el SVG, las medidas, el peso estimado y la transformación de trazados son código propio. El WebM (VP9, AV1 o VP8 con Opus) también lo codifica el navegador y lo empaqueta **webm-muxer** (MIT, del mismo autor que mp4-muxer; igual que con el MP4, se prefirió a Mediabunny por su licencia MPL-2.0). Al exportar a SVG se incluyen dentro del archivo las tipografías usadas: las incluidas en la app tienen licencia OFL-1.1, que permite incrustarlas; las que importe la persona solo se incluyen si su archivo lo permite (`OS/2.fsType`), y si no, el diálogo lo avisa. Para medir la accesibilidad y el rendimiento no se añadió ninguna herramienta de terceros a la app.

**Mejora, bloque 1 (Borrador y menú del clic derecho):** sin dependencias nuevas. El Borrador (zona de color, trazo que se ajusta al borde, capa de lo borrado) y el menú del clic derecho (posiciones, voltear, teclado) son código propio. «Todo el fondo (IA)» del Borrador reutiliza IS-Net (ver arriba). Los iconos del menú son de Lucide (ISC, ya incluida). El Borrador sirve para cualquier foto tuya, pero no lo uses para quitar marcas de agua de bancos de imágenes ni de contenido de terceros: la misma regla que «Eliminar objetos».

**Mejora, bloque 2 (edición de video por pistas):** sin dependencias nuevas. Las pistas, los clips (cortar, recortar, mover, duplicar, borrar con o sin hueco), el imán, la velocidad, el sentido inverso, el fotograma congelado, las transiciones entre clips, el encuadre (incluido el fondo desenfocado), el croma, los subtítulos (lectura y escritura de `.srt`) y la mezcla de audio con velocidad son código propio; los ajustes y filtros de cada clip reutilizan el procesado de fotos propio de la Etapa 4. La interfaz, sus textos y su distribución son propios; los iconos son de Lucide (ISC, ya incluida). **Subtítulos automáticos: no disponibles.** Los modelos de voz a texto que se valoraron (familia Whisper, pesos con licencia MIT) son legalmente viables, pero los que caben en el navegador de un equipo modesto se equivocan mucho en español y los que lo hacen bien son demasiado pesados; no se usa ningún servicio externo de pago. Los videos, audios y archivos `.srt` que importe la persona son suyos: debe tener derecho a usarlos.

**Mejora, bloque 3 (logo vectorial y pulido de la interfaz):** sin dependencias nuevas. El logo SVG (`public/marca/*.svg`, `src/brand/`) se redibujó a mano, trazado a trazado, a partir del logo propio de la persona (`public/marca/logo-noxara.png`, que no se modificó): ni la N ni las letras de NOXARA y STUDIO usan una tipografía de terceros; son trazados propios. Los PNG del icono de la pestaña (`favicon-32.png`, `apple-touch-icon.png`) salen de esos SVG. El logo, el nombre y el eslogan son la identidad de la persona; si los registras como marca o los usas comercialmente, consulta con un profesional. La supresión del reflejo verde del croma y el resto del pulido son código propio.

**Mejora, bloque 4 (correcciones tras la prueba de usuario):** sin dependencias nuevas. Las medidas seguras, «Traer a la página», las etiquetas con el nombre de los iconos, la hoja inferior del celular, el doble toque, las zonas seguras, el peso estimado del video por muestra y lo demás son código propio. Las **zonas seguras** son medidas propias, aproximadas y prudentes de dónde suelen tapar las apps de redes sociales: no copian la interfaz de ninguna app y pueden no coincidir exactamente con cada una.

**Mejora, bloque 5 (herramientas para redes):** sin dependencias nuevas. Las **35 plantillas nuevas** (publicaciones cuadradas y 4:5, historias, carruseles, portadas de video, anuncios, frases y videos con texto animado) son diseños y textos originales hechos para esta app con formas, degradados y las tipografías libres ya incluidas (OFL-1.1); no llevan fotos ni ilustraciones de terceros (los huecos para fotos son marcos vacíos) ni nombres de marcas reales, y sus textos de ejemplo son inventados. Los estilos de subtítulo, los títulos animados, la barra flotante, el kit de marca, las miniaturas de fotogramas y la onda, los filtros con miniatura, «Usar como fondo», «Reemplazar imagen» y «Cambiar de formato» son código propio. Los **logos del kit de marca** son de la persona: la app recuerda que deben ser suyos o con permiso. **Subtítulos automáticos:** siguen no disponibles (ver bloque 2).

Las ilustraciones, stickers, figuras decorativas, marcos, patrones y texturas se dibujaron para esta app con trazados propios (`src/core/elements/` y `src/core/document/patterns.ts`). No vienen de ninguna otra plataforma.

Las fuentes que importe la persona son suyas: la app avisa de que debe tener derecho a usarlas y no incluye en el `.noxara` las que su archivo marca como no incrustables.

## Licencia

Autor: **rolitoq132**.

Por decidir: elige una licencia para tu código, por ejemplo MIT, o indica "Todos los derechos reservados".

_Esto no es asesoramiento jurídico. Si vas a usar la app con fines comerciales o tienes dudas, consulta con un profesional._
