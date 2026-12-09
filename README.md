# NOXARA STUDIO

**CREATE WITHOUT LIMITS.** Suite creativa gratuita en español de México: diseños para vender (pines, photocards, stickers), redes sociales, video, Oficina (Excel, Word y PowerPoint) y Roblox. Tus proyectos se guardan en tu propio equipo, no en un servidor.

[![Licencia: GPL v3](https://img.shields.io/badge/licencia-GPL--3.0-blue.svg)](LICENSE)
[![Revisar y publicar](https://github.com/pedroeditsgrax1-cell/noxara-studio/actions/workflows/publicar.yml/badge.svg)](https://github.com/pedroeditsgrax1-cell/noxara-studio/actions/workflows/publicar.yml)

Creada por **rolitoq132**. Inspirada en las funciones generales de Canva y CapCut, pero es una aplicación original: ver [LEGAL.md](LEGAL.md).

## Descargar

| Dónde | Qué bajar | Se actualiza |
| --- | --- | --- |
| **Navegador** | Nada: abre [noxara-studio.vercel.app](https://noxara-studio.vercel.app) | Siempre la versión más nueva |
| **Windows 10 y 11** | [NOXARA-STUDIO-Setup.exe](https://github.com/pedroeditsgrax1-cell/noxara-studio/releases/latest/download/NOXARA-STUDIO-Setup.exe) | Sola, al abrirla |
| **Android** | [NOXARA-STUDIO.apk](https://github.com/pedroeditsgrax1-cell/noxara-studio/releases/latest/download/NOXARA-STUDIO.apk) | Sola (abre la versión publicada); si algún día hace falta una APK nueva, la app te avisa |

Todas las versiones están en [Releases](https://github.com/pedroeditsgrax1-cell/noxara-studio/releases/latest).

- **Windows** puede decir «Windows protegió tu PC» porque el instalador no tiene firma digital de pago: pulsa **Más información** y **Ejecutar de todas formas**.
- **Android** pide permitir «instalar apps de origen desconocido», porque la app no está en Play Store.

## ¿Es seguro? Por qué puedes confiar

- **El código es abierto** ([GPL-3.0](LICENSE)): cualquiera puede leer todo lo que hace la app, aquí mismo.
- **Los instaladores no los arma una persona en su computadora:** los arma GitHub Actions a la vista de todos, desde este código ([ver cada armado](https://github.com/pedroeditsgrax1-cell/noxara-studio/actions/workflows/publicar.yml)). Cada versión trae `SHA256SUMS.txt` y una **constancia de origen** de GitHub que prueba de qué código salió cada archivo.
- **Tus proyectos no salen de tu equipo.** No hay servidores de Noxara que guarden tus diseños. Lo poco que sale (buzón de sugerencias, modelos de IA que aceptas descargar, pedidos de tu página de Tally si la conectas) está explicado en la [política de privacidad](https://noxara-studio.vercel.app/privacidad.html).
- **Sin anuncios, sin rastreadores y sin cobros.**
- **Más de 1 200 pruebas automáticas** revisan cada cambio antes de publicarlo.

### Comprobar una descarga (opcional)

```bash
# Que el archivo es idéntico al que se publicó:
sha256sum -c SHA256SUMS.txt --ignore-missing
# Que salió de este repositorio y de GitHub Actions (necesita GitHub CLI):
gh attestation verify NOXARA-STUDIO-Setup.exe --repo pedroeditsgrax1-cell/noxara-studio
```

En Windows, sin instalar nada: `certutil -hashfile NOXARA-STUDIO-Setup.exe SHA256` y compáralo con `SHA256SUMS.txt`.

## Colaborar

¿Quieres agregar algo, arreglar un error o proponer una idea? Lee [CONTRIBUTING.md](CONTRIBUTING.md). Para reportar un problema de seguridad, usa [SECURITY.md](SECURITY.md) (en privado, no en un issue público).

## Licencia

NOXARA STUDIO es software libre: puedes usarlo, estudiarlo, compartirlo y mejorarlo bajo la [Licencia Pública General de GNU, versión 3](LICENSE) o posterior. Si publicas una versión modificada, también tiene que ser libre y con su código. Se ofrece **sin ninguna garantía**. Las tipografías, iconos y bibliotecas de terceros tienen sus propias licencias libres, listadas en [LEGAL.md](LEGAL.md).

## Instalar desde el navegador

La web también se instala como app (en computadora, Android, iPhone y iPad), con su nombre, su icono y su propia ventana, y abre **sin conexión** después de la primera visita. En Chrome, Edge o Android aparece el botón **Instalar app** en Inicio y en Configuración (solo cuando el navegador lo permite). En iPhone o iPad: en Safari, toca **Compartir** y elige **Añadir a pantalla de inicio**. Lo pesado (por ejemplo, el motor de IA) se guarda para usarlo sin conexión la primera vez que lo usas. Cuando se publica una versión nueva, la app avisa **Hay una versión nueva · Actualizar**; tus proyectos se quedan como están.

## Estado

Las 10 etapas de la ficha están construidas y probadas. Ya funcionan:

- **Etapa 1:** interfaz, navegación, inicio, sistema de proyectos, plantillas y biblioteca básica.
- **Etapa 2:** editor a pantalla completa con lienzo: seleccionar, mover, girar, redimensionar, agrupar, alinear y distribuir; capas, inspector, reglas, guías, cuadrícula y ajuste inteligente; deshacer, copiar entre proyectos y zoom; autoguardado, versiones y recuperación tras un cierre inesperado.

- **Temas de la interfaz:** 12 temas, claros y oscuros, desde el engranaje de la barra superior y del editor, o en Configuración.
- **Etapa 3:** texto completo (16 tipografías libres, negrita, cursiva, subrayado, espaciado, interlineado, contorno, sombra, degradado, curvatura real y efectos listos), fuentes propias importadas (TTF, OTF, WOFF y WOFF2), panel de **Elementos** con formas, líneas, flechas, iconos, ilustraciones, stickers, marcos y figuras, SVG editables, fondos con degradado, textura, patrón o foto, imágenes que se sustituyen, se sueltan sobre el lienzo o se pegan, capas completas (también dentro de los grupos) y biblioteca con carpetas, favoritos y «dónde se usa».
- **Etapa 4:** edición de fotos no destructiva: recortar sobre la foto (libre o con proporción), girar, voltear, enderezar, corregir la perspectiva, luz, niveles, color, desenfoque, nitidez, viñeta, transparencia, 13 filtros propios con intensidad, máscara pintada a pincel y comparación con el original. Tu archivo original nunca cambia.
- **Etapa 5:** eliminar objetos, texto superpuesto y marcas de agua **propias** de tus fotos: selección con pincel, polígono o rectángulo, ajuste de bordes, relleno clásico (sin IA) o relleno inteligente con IA local, vista previa con antes y después, y aceptar o descartar.
- **Etapa 6:** recortar, mejorar y ampliar imágenes: recorte libre opcional, 1x (solo recortar), 1.5x, 2x, 3x, 4x o medidas propias; ampliación tradicional (vecino más cercano, bilineal, bicúbica o Lanczos) o superresolución con IA local; comparación antes y después con zoom real; aplicar al diseño o a la biblioteca y descargar el PNG exacto.

- **Etapa 7:** apartado de **Herramientas IA** con las 12 herramientas de la ficha y su estado real: quitar fondos, expandir imágenes, restaurar fotos, mejora de calidad, ampliación inteligente, relleno inteligente y eliminar objetos funcionan; las demás dicen por qué aún no.
- **Etapa 8:** documentos y presentaciones: panel de páginas, fondo para todas, transiciones, modo presentación con vista del presentador y notas, «Mis plantillas», número de página automático y exportar a PDF, PNG o ZIP por páginas o rango.
- **Etapa 9:** animación y video: entradas, salidas y énfasis por objeto, línea de tiempo con fotogramas clave, video y audio importados, la presentación con animaciones y exportar a **MP4** (con sonido) y **GIF animado**.
- **Etapa 10:** exportación avanzada: **JPG**, **WebP** y **SVG vectorial**, tamaño de 0.5x a 4x o medidas exactas, calidad, fondo transparente, peso estimado antes de exportar, PDF con calidad ajustable, video **WebM**, GIF sin fondo, videos largos escritos directo en un archivo y sonido en el modo presentación.

- **Mejora (bloque 1):** revisión general, eliminar marcas propias más fiable, **Borrador** de imagen y **menú del clic derecho**.
- **Mejora (bloque 2):** **edición de video por pistas** en la línea de tiempo.
- **Mejora (bloque 3):** **logo vectorial** propio y **pulido de la interfaz**.
- **Mejora (bloque 4):** **correcciones tras la prueba de usuario** (medidas seguras, video más claro, celular y nombres de los iconos).
- **Mejora (bloque 5):** **más herramientas para redes** (35 plantillas nuevas, barra flotante, kit de marca, estilos de subtítulo, títulos animados, miniaturas reales y cambiar de formato).
- **Mejora (bloque 6):** **tono natural al cambiar la velocidad** y **app instalable** que abre sin conexión.
- **Mejora (bloque 7):** **video profesional**: música y efectos de sonido propios, ajuste al ritmo, efectos de video, más transiciones, movimientos listos, ducking, **subtítulos automáticos** en tu equipo, momentos recomendados y modo video.
- **Versión 1.2.0:** **conexión con IA (MCP)**: Claude Desktop y otras apps de IA pueden crear y editar diseños (ver abajo).
- **Mejora (bloque 8):** **asistente** gratuito y sin conexión (ayuda propia con buscador, recorridos guiados y sugerencias según la pantalla) y **buzón de quejas y sugerencias**.

Los atajos de teclado están en el botón **Atajos** del editor.

## Lo nuevo de la versión 1.2.2, en corto

- **Cuentas de Google e invitado:** al abrir Noxara eliges **Continuar con Google** o **Entrar como invitado**. Con Google, los proyectos se guardan en tu computadora en un espacio propio de cada cuenta; la primera cuenta se queda con los proyectos que ya había. Como invitado, todo se borra al cerrar. La foto de la cuenta está arriba a la derecha y en **Configuración → Cuenta** se cierra sesión. Configurarlo: `docs/cuentas-google.md`.
- **Hojas para tu impresora** al crear un diseño: Carta, A4, Oficio, Oficio largo, Media carta, Ejecutivo, A5, A6, B5 y fotos 4 × 6, 5 × 7 y 8 × 10.

## Lo nuevo de la versión 1.2.0, en corto

- **Conexión con IA (MCP)** (**Configuración → Conexión con IA (MCP)**): con el conector `noxara.mcpb` instalado en Claude Desktop (o el de la carpeta `mcp/noxara-mcp` en Cursor, VS Code, LM Studio o Claude Code), la IA puede crear proyectos, agregar textos, formas y páginas, cambiar fondos y ver cómo quedó cada página. Con el proyecto abierto, los cambios se ven al momento y se deshacen con Ctrl+Z.
- **Privado:** el conector solo escucha en `127.0.0.1` y solo acepta a Noxara. Nada sale de la computadora.
- **Probar conexión** explica qué falta si no conecta (conector apagado, navegador que bloquea la red local o dirección no permitida).
- **App de escritorio en el repositorio** (`desktop/`) y **publicación automática**: al subir una versión nueva a `main`, GitHub arma el instalador de Windows y el conector y los publica en Releases.

## Lo nuevo de la mejora (bloque 8), en corto

- **Asistente** (botón **Ayuda**, el salvavidas de la barra superior, o la tecla **F1**; en el celular, dentro del menú **⋯** del editor): un panel **¿En qué te ayudo?** con tres pestañas.
  - **Preguntar:** escribe tu duda con tus palabras; no importan los acentos ni las faltas («como kito el fondo» encuentra «Quitar el fondo de una foto»). Responde con la ayuda propia de la app (más de 40 artículos, de crear un diseño a los subtítulos automáticos, los momentos recomendados o instalar la app) y, si no lo sabe, lo dice. Funciona sin conexión y no envía tu pregunta a ningún sitio.
  - **Recorridos:** guías paso a paso que señalan los botones de verdad: tu primer diseño, hacer una publicación, editar una foto, quitar el fondo, editar un video (línea de tiempo, música, subtítulos y momentos), exportar e instalar la app. **Siguiente**, **Atrás** y **Salir** siempre a la vista; si un botón no está en pantalla, abre lo necesario o lo explica.
  - **Buzón:** el formulario de abajo.
  - **Sugerencias según la pantalla:** un punto en el botón **Ayuda** avisa si hay una idea para donde estás (Inicio, editor, modo video…). Se leen al abrir el asistente, nunca saltan encima. **No volver a mostrar** las cierra para siempre; en Configuración se apagan o se recuperan.
- **Buzón de quejas y sugerencias** (desde el asistente, **Configuración → Ayuda y sugerencias** o el menú **⋯** del editor): tipo (queja, sugerencia, error, felicitación u otro), mensaje y correo **opcional** (solo para responderte). Antes de enviar ves la línea que se añade con la versión de la app y tu navegador; no se envía nada más. Va al formulario de Google de la persona autora. **Sin conexión**, el mensaje se guarda en el equipo y se envía solo al volver; si el envío falla, igual. Hay una pausa de un minuto entre mensajes y un enlace para abrir el formulario en el navegador. Funciona también en la app instalada y en la app de Windows.
- **Sin modelo de lenguaje:** se valoró un modelo pequeño que corriera en el equipo para redactar respuestas, y se descartó por ahora (los libres que escriben bien en español pesan de 350 MB a 1 GB y piden una gráfica moderna). El asistente responde con la ayuda escrita, que no inventa.

## Lo nuevo de la mejora (bloque 7), en corto

- **Música y sonidos** (botón **Música y sonidos**): 12 estilos de música creados por la propia app (energético, tranquilo, corporativo, épico, lo-fi, electrónico, hip hop, synthwave, acústico, suspenso, alegre y ambiental), con duración ajustable, bucle sin corte, fundidos y «otra versión»; y 16 efectos de sonido (golpe, barrido, clic, subida, notificación, pop, campana, éxito, redoble, cámara…). Se escuchan antes y se insertan como un audio más: viajan en el `.noxara` y salen en el video.
- **Ajuste al ritmo:** la música propia trae marcados sus golpes; en un audio tuyo, **Detectar los golpes**. Se ven en la regla de la línea de tiempo y, con el **imán a los golpes**, los clips y el cabezal (para cortar) se pegan a ellos.
- **Efectos de video por clip** (panel **Animar**): sacudida, zoom de impacto, destello, falla digital, aberración de color, VHS, desenfoque de movimiento, viñeta, grano, blanco y negro y ralentí con desenfoque, cada uno con intensidad, inicio y duración. Iguales en la vista previa, la presentación y el video exportado.
- **Más transiciones entre clips:** barridos hacia los cuatro lados, giro, desenfoque, destello, zoom rápido y deslizar con rebote, además de las de antes.
- **Movimientos listos:** acercamiento y alejamiento lentos, paneos, giro suave y aparecer; ponen dos fotogramas clave que luego ajustas.
- **Ducking:** marca un audio como música y baja solo mientras suena una voz (otro audio o el sonido de un video).
- **Subtítulos automáticos** (ventana **Subtítulos**): escuchan el sonido de la página y escriben los subtítulos con sus tiempos, en tu equipo, con el modelo libre Whisper. Calidad **Rápida** (131 MB) o **Precisa** (214 MB), español por defecto y otros 15 idiomas, opción de **resaltar la palabra que se dice**. El modelo se descarga una sola vez y solo si aceptas.
- **Momentos recomendados** (botón **Momentos**): analiza un video (cambios de escena, picos de sonido, voz y frases) y propone los mejores tramos para un video de 15, 30 o 60 s con su puntuación y el porqué; **Crear borrador** los pone seguidos en una página nueva.
- **Modo video:** al abrir un proyecto de video, la línea de tiempo sale amplia y la música a mano.

## Lo nuevo de la mejora (bloque 6), en corto

- **Tono natural:** al acelerar o frenar un clip de video o de audio (0.25x a 4x), la voz y la música conservan su tono en la vista previa, la presentación y lo exportado (MP4 y WebM). Cada clip tiene la casilla **Conservar el tono** (activada); si la quitas, el sonido se vuelve agudo al acelerar y grave al frenar, como antes. Los proyectos guardados antes pasan a conservar el tono.
- **App instalable:** ver «Instalar desde el navegador» arriba.

## Lo nuevo de la mejora (bloque 5), en corto

- **Plantillas para redes:** 35 diseños nuevos y propios (45 en total) por categorías: publicación cuadrada, vertical 4:5, historia, carrusel de varias páginas, portada de video, anuncio, frase y video vertical con texto animado. En **Plantillas** se filtran por categoría y sus miniaturas se dibujan con el mismo motor del editor (con las tipografías de verdad). En historias y videos verticales los textos quedan dentro de la zona segura.
- **Barra flotante:** al elegir algo aparece junto a él una barra con lo básico: en textos tipografía, tamaño, color, negrita y alineación; en formas relleno y borde; en fotos editar, recortar y quitar fondo; en todo opacidad, duplicar, eliminar y «⋯» (el menú del clic derecho). Se pone encima del objeto o, si no cabe, debajo, para no taparlo; funciona con el teclado (flechas) y con el dedo.
- **Kit de marca** (botón **Marca**): tus colores, tus tipografías de título, subtítulo y cuerpo, y tus logos. Se guarda en este navegador. Un toque pone un color en lo elegido; **Aplicar el kit a esta página** pone tus tipografías según el tamaño de cada texto y cambia los colores del diseño por los tuyos (se deshace con Ctrl + Z). El selector de color tiene un botón con los **Colores del documento** y los del kit.
- **Textos listos** (botón **Textos listos**): **títulos animados** que se añaden con un clic (Impacto, Deslizar, Rebote, Acercar, Giro, Flotar, Dos líneas, Etiqueta y Parpadeo) y **estilos de subtítulo** (Clásico, Grande con contorno, Caja de fondo, Palabra resaltada, Cinta de color, Neón y Mínimo), que van a todos los subtítulos de la página. En cualquier texto puedes poner **caja de fondo** y **palabras resaltadas** desde el panel.
- **Miniaturas reales:** los clips de video muestran sus fotogramas en la línea de tiempo y los de audio su onda; en la biblioteca, los videos muestran un fotograma (pasa el puntero para ver otros momentos) y los audios su onda. Se calculan en segundo plano.
- **Filtros con miniatura:** cada filtro muestra cómo queda tu foto.
- **Clic derecho en una foto:** **Usar como fondo** y **Reemplazar imagen…** (conserva tamaño, posición y ajustes de luz, color y filtro).
- **Cambiar de formato** («⋯» → Cambiar formato): crea una copia adaptada a otro formato (por ejemplo, de cuadrado a historia); el diseño original no cambia.
- **Subtítulos automáticos:** llegaron en el bloque 7 (arriba).

## Lo nuevo de la mejora (bloque 4), en corto

- **Medidas seguras:** ancho, alto, X e Y tienen límites razonables (un objeto mide como mucho 5 veces el lado mayor de la página); si escribes un número sin sentido, se ajusta y te avisa. **Candado de proporción** junto a ancho y alto (puesto por omisión en fotos y videos). **Traer a la página** (en el panel y en el clic derecho → Posición) devuelve a la vista un objeto que quedó fuera; si no cabe, lo achica.
- **Panel de propiedades:** primero lo que más se usa (relleno, color, tipografía, tamaño de letra); **Posición y tamaño** va en una sección plegable. En el celular el panel es una **hoja inferior** que deja ver el lienzo.
- **Eliminar objetos:** **Aceptar** y **Descartar** quedan fijos al pie del panel; la foto se ve con sus ajustes y filtros mientras eliges.
- **Borrador:** lo transparente se ve sobre un **tablero claro**; el semiautomático explica sus pasos y borra solo el lado del color donde empezaste el trazo.
- **Video:** un clip nuevo va **al final de la pista de su tipo** (o, si lo eliges, **en el cabezal**); las pistas vacías se quitan con un toque y las pistas se **renombran** con doble clic. Al añadir o editar algo, el lienzo vuelve a modo edición y muestra solo lo que está activo en el cabezal. Un **subtítulo nuevo** empieza vacío (no sale en el video hasta que escribes) y cae dentro de la **zona segura**.
- **Zonas seguras:** en historias y videos verticales, un rayado marca dónde suelen tapar las redes sociales (arriba, abajo y a la derecha). Se apaga en «⋯» → Zonas seguras.
- **Exportar:** en un proyecto de video empieza en **MP4**, el botón **Exportar** queda fijo abajo y el peso del video se calcula codificando una muestra real (antes daba el máximo, varias veces más). Si exportar se cancela o falla, todo se cierra.
- **Nombres de los iconos:** al pasar el ratón, llegar con el teclado o mantener pulsado con el dedo, cada botón de solo icono dice su nombre; donde cabe, lleva texto. El engranaje se llama **Temas**.
- **Imágenes:** importar una imagen desde el editor ya la pone en la página (y queda en la biblioteca).
- **Proyectos:** un proyecto nuevo nunca repite nombre («Historia 2») y puedes escribir su nombre al crearlo; en Inicio, las tarjetas de formato llevan «+ Nuevo» y no se confunden con tus proyectos recientes. Formatos nuevos: **video vertical 9:16**, **video horizontal 16:9** y **publicación vertical 4:5**.
- **Celular:** botón **Exportar** a la vista, reglas ocultas por omisión, nombre del proyecto entero, **doble toque** en un texto para escribir y **Editar texto** al mantenerlo pulsado.

## Lo nuevo de la mejora (bloque 3), en corto

- **Logo en SVG:** el logo de NOXARA STUDIO redibujado en vectores a partir de tu logo (`public/marca/logo-noxara.png`, que no se tocó): nítido a cualquier tamaño, sin fondo y sin depender de tipografías. En `public/marca/` están la versión completa (`noxara-logo.svg`, para fondos oscuros), la completa para fondos claros (`noxara-logo-fondo-claro.svg`), solo el símbolo (`noxara-simbolo.svg`) y la de una sola tinta en morado, que funciona sobre claro y sobre oscuro (`noxara-logo-una-tinta.svg` y `noxara-simbolo-una-tinta.svg`). La pestaña del navegador lleva el símbolo (`favicon.svg`, con `favicon-32.png` de respaldo) y el iPhone o iPad usan `apple-touch-icon.png` al guardarla en la pantalla de inicio. Si cambias el logo en `src/brand/logo.ts`, ejecuta `node scripts/generate-logo.mjs` dentro de `app/`.
- **El logo en la app:** portada, configuración, navegación, estados vacíos y pantallas de carga usan el logo nuevo, con los colores de cada uno de los 12 temas.
- **Menús siempre opacos y encima de todo:** el menú del clic derecho, los de las páginas, el buscador y el selector de temas aparecen sin transparencia (antes, a mitad de su animación se veía lo de debajo) y por encima de las barras. En el teléfono, un submenú que tapa el menú empieza con **Volver**.
- **Línea de tiempo en el teléfono:** botón para **plegarla** (queda solo la barra de reproducción y el lienzo recupera el alto) y borde superior para **cambiar su alto** arrastrando (o con las flechas; doble clic vuelve al de siempre). A 390 px, la duración, el formato y el zoom van tras el botón **Duración, formato y zoom**.
- **Croma sin filo verde:** el borde de lo recortado ya no deja un contorno verdoso: se descuenta el verde del telón en el borde semitransparente y se quita el reflejo en los 2 píxeles de alrededor. Igual en la vista previa y en lo exportado.
- **Pulido:** la pestaña «Propiedades y capas» ya se lee entera; estados vacíos con el símbolo y panel teñido; pantallas de carga con el símbolo (quieto si tienes activado «reducir movimiento»); transiciones de color iguales en todos los botones pequeños.

## Lo nuevo de la mejora (bloque 2), en corto

- **Pistas:** la línea de tiempo (botón de la claqueta) ahora tiene pistas de video, imagen, texto, elementos, subtítulos y audio, de arriba abajo como las capas. Cada pista lleva varios clips uno tras otro. **Añadir** pone en el cabezal un video, imagen o audio de tu biblioteca (o uno que importes), un texto o un subtítulo, o crea una pista nueva. Cada pista tiene ojo (ocultar), candado (bloquear) y, las de audio, silencio; su botón de opciones la sube, la baja o la quita.
- **Clips:** arrástralos para moverlos (también a otra pista) y arrastra sus bordes para recortarlos; en un video, el recorte del archivo se mueve con el borde. **S** corta en el cabezal, **Ctrl + D** duplica, **Supr** borra dejando el hueco y **Mayús + Supr** borra cerrándolo. Con el teclado: flechas (Mayús, 1 s) y **Alt + flechas arriba/abajo** para cambiar de pista. El **imán** pega los bordes a otros clips y al cabezal. **Acercar / alejar** (o Ctrl + rueda) y «Ver la página entera».
- **Clic derecho** (o mantener pulsado con el dedo, o **Mayús + F10**) sobre un clip: cortar, duplicar, borrar, **velocidad** (0.25x a 4x), **al revés**, **congelar fotograma** (2 s quietos), **separar el audio**, silenciar, **transición** desde el clip anterior, **encuadre** y mover de pista.
- **Transiciones entre clips:** fundido cruzado, fundido pasando por el fondo, deslizar, empujar o acercar, de 0.1 a 5 s. Pega un clip detrás de otro en la misma pista y toca el rombo de su esquina.
- **Encuadre por clip** (imagen o video, en el panel **Diseño**): encajar, llenar, recortar (zoom y centro) o **fondo desenfocado** para rellenar los bordes. **Formato** del video arriba en la línea de tiempo: 9:16, 16:9, 1:1, 4:5 o 3:4; los clips con encuadre llenan la página nueva.
- **Color y croma por clip de video:** los mismos ajustes de luz, color, detalle y filtros que las fotos, y **croma** para quitar un fondo verde (o del color que elijas; en Chrome puedes tomarlo de la pantalla) y ver lo de la pista de abajo.
- **Texto y subtítulos:** textos con su tiempo en una pista de texto. La ventana **Subtítulos** lista cada uno con su texto, inicio y final; añade en el cabezal, **importa y descarga .srt** e iguala el estilo. Los subtítulos automáticos aún no están disponibles (la ventana explica por qué).
- **Audio:** varias pistas de música con varios clips, volumen, silencio, velocidad, al revés y fundidos; **separar el audio** de un video lo pone en una pista de audio y deja el video mudo.
- **Igual en todas partes:** la vista previa, la presentación y lo exportado (MP4, WebM, GIF) muestran lo mismo, fotograma a fotograma. Todo se deshace paso a paso y viaja en el `.noxara`.
- **Límites:** al revés, la vista previa puede ir a saltos (el navegador no reproduce video hacia atrás); en el exportado va fluido. Una página dura como mucho 10 minutos. (Desde el bloque 6 la velocidad ya no cambia el tono, salvo que lo elijas.)

## Lo nuevo de la mejora (bloque 1), en corto

- **Borrador:** en la edición de foto (doble clic en una imagen), la herramienta **Borrador** vuelve transparente la parte que elijas. Tres modos:
  - **Manual:** pinta para borrar; **Recuperar** (o la tecla **X**) devuelve lo borrado. Tamaño y dureza del pincel; con lápiz, la presión cambia el tamaño. **[** y **]** cambian el tamaño.
  - **Automático:** un clic borra la zona de color parecido (con tolerancia, solo la unida al punto o en toda la foto), o **Todo el fondo (IA)** con el modelo de quitar fondos.
  - **Semiautomático:** pinta por encima y dentro del trazo solo se borra lo que se parece al color bajo el centro del pincel: el borde se ajusta solo al contorno. Luego corriges con el modo manual.
  - Se ve sobre cuadros (lo transparente), cada paso se deshace con Ctrl + Z, **Restaurar todo** lo devuelve, y se ve igual en el lienzo, la miniatura, PNG, SVG, PDF y video. Tu archivo original no cambia. Convive con la máscara, «Quitar fondo» y «Eliminar objetos».
- **Menú del clic derecho:** sobre un objeto, varios o el lienzo (también manteniendo pulsado con el dedo, con la tecla **Menú** o con **Mayús + F10**): copiar, pegar, duplicar, eliminar, bloquear, ocultar, agrupar, orden de capas, voltear, editar foto, borrador, quitar fondo, animar, guardar como plantilla y, en el lienzo, seleccionar todo, deshacer, zoom, cuadrícula, reglas y añadir página. **Posición en la página** coloca lo elegido en el centro, centrado en horizontal o vertical, o en cualquiera de las 8 posiciones del borde, con margen opcional, y alinea o reparte entre objetos. Cada opción es un paso de deshacer y muestra su atajo.
- **Atajos nuevos:** Ctrl + A (seleccionar todo), Ctrl + ] y Ctrl + [ (subir o bajar una capa), con Mayús (al frente o al fondo) y Ctrl + Mayús + L (bloquear).
- **Eliminar marcas propias:** el relleno clásico ya no copia trozos lejanos (otra marca, el cielo) dentro del hueco, y en un PNG con transparencia (clásico o IA) el borde entre lo opaco y lo transparente queda nítido, sin velo, y el borde difuminado de un sujeto ya no se alarga dentro de lo eliminado.

## Lo nuevo de la Etapa 10, en corto

- **Dónde está:** **Exportar PNG** sigue sacando la página actual al instante. El botón de al lado, **Exportar en otro formato**, abre el diálogo con todos los formatos agrupados: imagen (PNG, JPG, WebP, SVG), documento (PDF), movimiento (MP4, WebM, GIF) y proyecto (`.noxara`). Para cada uno eliges la página actual, todas o un rango («1-3, 5»); varias imágenes se descargan juntas en un ZIP.
- **Tamaño:** mitad (0.5x), real, doble, triple, cuádruple (4x) o **medidas exactas** en píxeles, con «Mantener la proporción del diseño». Sin ella, la imagen se estira y el diálogo lo avisa. Si pides más de lo que aguanta el navegador (16 384 px por lado o 50 megapíxeles), se reduce y también lo dice.
- **Calidad:** en JPG y WebP, de 10 a 100 % («desde 80 % casi no se nota»). WebP también puede ir **sin pérdida**. En el PDF con JPG eliges la calidad de sus imágenes.
- **Fondo transparente:** «Quitar el fondo de la página» deja transparente lo que no tiene objetos en PNG, WebP, SVG y GIF. JPG no admite transparencia: ahí eliges el **color** que se ve en lo transparente (por omisión, blanco). En un GIF los bordes suaves se ven con escalones (el GIF solo tiene píxeles visibles o invisibles). MP4 y WebM siempre llevan el fondo.
- **Peso estimado:** antes de exportar, el diálogo dice cuánto pesará más o menos (codifica una muestra pequeña con los mismos ajustes). En el video y el GIF es una cuenta según la duración y la calidad.
- **SVG vectorial:** formas, líneas, iconos, degradados, sombras y textos quedan como vectores: se amplía sin perder nitidez y el texto sigue siendo texto. Las tipografías van incluidas en el archivo. Las fotos editadas y los videos van dentro como imagen (los videos con su primer fotograma); las animaciones no. En un navegador se ve igual que el PNG; otros programas de diseño pueden dibujar distinto las sombras, el contorno del texto o las tipografías incluidas, y el diálogo lo avisa. Si una tipografía importada no permite incluirse, el diálogo la nombra.
- **Video WebM:** lo mismo que el MP4 (animaciones, transiciones, videos y sonido) con códecs abiertos: VP9 con sonido Opus (o AV1 o VP8 si el navegador no tiene VP9). El diálogo dice qué códec usará. Si el navegador no puede, aparece desactivado con la razón.
- **Videos largos:** en Chrome y Edge, «Guardar directo en un archivo» te pregunta dónde guardarlo y lo escribe mientras se crea, sin llenar la memoria. Brave trae esa función desactivada: ahí el video se descarga al terminar.
- **Sonido al presentar:** en el modo presentación cada página suena con lo suyo (pistas de audio y videos con sonido), igual que en el video. El botón del altavoz o la tecla **M** lo silencian.
- **MP4 más limpio:** el MP4 ya no lleva la línea gris de 1 píxel en el borde inferior que dejaba el codificador por hardware en algunas medidas.

## Lo nuevo de la Etapa 9, en corto

- **Animar un objeto:** elígelo y abre la pestaña **Animar** del panel derecho. **Entrada** y **Salida**: aparecer, fundido, deslizar (desde un lado), escalar, saltar, girar o caer con rebote, con su duración y su **velocidad** (constante, acelerar, frenar al llegar, suave, con impulso o rebote). **Énfasis**: latido, balanceo, parpadeo, flotar o girar sin parar, repetido mientras el objeto está en escena. **En escena**: en qué segundo aparece y cuándo se va (o hasta el final de la página). Dentro de un grupo se anima el grupo entero.
- **Línea de tiempo:** el botón de la claqueta en la barra superior la abre bajo el lienzo. **Reproducir / Pausar** (también **Espacio** en la vista previa), la **duración de la página** y una **barra por objeto**: arrástrala para moverla y arrastra sus bordes para cambiar cuándo aparece y cuándo se va (ratón, dedo o flechas; Mayús salta de 1 s). El **cabezal** se arrastra por la regla o se mueve con flechas, Inicio y Fin.
- **Vista previa exacta:** al reproducir o mover el cabezal, el lienzo muestra el fotograma tal como saldrá en el video. Toca el lienzo o pulsa **Esc** para volver a editar.
- **Fotogramas clave:** mueve el cabezal y pulsa **Añadir fotograma clave**: toma la pose que el objeto ya tiene ahí (no salta). Cambia su posición, tamaño, giro, opacidad y la curva hasta él; entre dos fotogramas el objeto se mueve solo. En la línea de tiempo son rombos: se arrastran, se mueven con flechas y se borran con **Supr**. Todo se deshace con **Ctrl + Z**.
- **Video:** importa MP4 o WebM en la biblioteca (150 MB como máximo) y tócalo para insertarlo. En **Propiedades** recortas en qué segundo empieza y termina, lo silencias o bajas su volumen, lo repites y eliges el encaje. Se reproduce cuando el objeto aparece en la línea de tiempo. En el editor, el PNG y el PDF se ve su primer fotograma.
- **Audio:** importa MP3, WAV, OGG o M4A (40 MB como máximo): entra como pista del diseño desde la página actual. En la línea de tiempo se arrastra y se recortan sus extremos; en **Animar** (sin nada elegido) ajustas inicio, recorte, duración, volumen y fundidos. Suena al reproducir y va dentro del MP4. Video y audio viajan en el `.noxara`.
- **Presentación:** las páginas con animaciones o videos se reproducen al llegar. Si tu sistema pide reducir el movimiento, los objetos solo aparecen con un fundido corto (el MP4 y la vista previa muestran la animación completa).
- **Exportar MP4:** las páginas elegidas una tras otra, con animaciones, transiciones, videos y audio (AAC). Tamaño real, 1080p o 720p; 24, 30 o 60 fps; calidad alta, media o baja. Ves cuánto durará y cuánto pesará, el avance por fotograma con el tiempo que falta, y puedes cancelar. Lo codifica tu navegador: si no puede (le falta WebCodecs o H.264), la opción aparece desactivada y dice por qué.
- **Exportar GIF:** 320, 480 o 720 px de lado mayor, 10, 15 o 20 fps, con o sin bucle, sin sonido. Avisa si va a pesar mucho.

## Lo nuevo de la Etapa 8, en corto

- **Páginas:** la tira de abajo del editor muestra todas las páginas. **+** añade una en blanco (o **Ctrl + Intro**); el botón de plantilla debajo añade páginas **desde una plantilla** tuya o incluida, adaptadas al tamaño del diseño. Un clic salta a la página; **Re Pág / Av Pág** también. El menú **⋯** de la página actual duplica, renombra, mueve, guarda como plantilla o elimina (con **Deshacer**). Para reordenar, arrastra la miniatura con el ratón, el asa de la esquina con el dedo, o usa **Alt + flechas** con el foco en la tira. **Supr** elimina y **F2** o doble clic renombran.
- **Fondos:** en el panel de la página, **Usar este fondo en todas las páginas**.
- **Presentación:** en el panel de la página eliges la **transición al llegar** (fundido, deslizar, empujar, acercar o barrido), su duración y las **notas del presentador**. El botón ▶ de la barra presenta a pantalla completa desde la página actual (el menú ⋯ también desde el inicio). Avanza con flechas, Espacio, clic o deslizando el dedo; **Esc** sale. La **vista del presentador** muestra la siguiente página, tus notas y el tiempo. Si tu sistema pide reducir el movimiento, las transiciones pasan a un fundido corto.
- **Mis plantillas:** guarda una página o el diseño entero como plantilla (menú de la página o menú ⋯ del editor). Aparecen en **Plantillas** y en **Crear diseño**; desde ahí las usas, renombras o eliminas. Las incluidas no cambian.
- **Número de página:** en el panel de la página, **Insertar número de página**. Se actualiza solo al añadir, quitar o mover páginas, en formato «3» o «3 / 12».
- **Exportar:** **Exportar PNG** sigue sacando la página actual al instante. El botón de al lado abre **Exportar** con más opciones: **PDF** (todas, la actual o un rango como «1-3, 5»; 72, 150 o 300 ppp; JPG ligero o sin pérdida) con el tamaño real de cada hoja, **PNG** de una página o de varias en un ZIP (tamaño real o doble) y el **proyecto editable .noxara**. Ves el avance página por página y puedes cancelar.
- **Límite honesto del PDF:** cada página va como imagen de alta resolución. Se ve igual que en el diseño (fuentes, fotos editadas, eliminados), pero su texto no se puede seleccionar ni buscar.

## Lo nuevo de la Etapa 7, en corto

- **Dónde está:** **Herramientas → Apartado de IA** (o en Inicio). En el editor, el panel de una foto tiene **Quitar fondo**, **Expandir** y el enlace **Herramientas IA**; en el modo foto, las herramientas **Fondo** y **Expandir** del riel. En la Biblioteca, el menú de cada imagen.
- **Quitar fondo:** el modelo IS-Net (Apache-2.0, 170 MB) se descarga una vez, solo si lo aceptas, o lo cargas desde tu disco. En el editor, el fondo queda oculto con la **máscara** de la foto: tu original no cambia, se deshace con Ctrl + Z y la retocas con **Retocar con el pincel** («Pintar» oculta más, «Borrar» recupera). Como herramienta propia te da un PNG sin fondo para descargar o guardar en la biblioteca. «Refinar bordes finos» mejora mechones y contornos si el sujeto y el fondo tienen colores distintos. Tarda unos 4–8 s con aceleración gráfica.
- **Expandir imagen:** agranda el lienzo de una foto hacia los lados (proporciones rápidas, porcentaje o píxeles por lado) y reconstruye lo nuevo **con IA** (LaMa, el modelo del relleno inteligente) o con el **relleno clásico, sin IA**. Ves cuántas zonas y cuánto tiempo costará, el avance y puedes cancelar. Tu foto queda idéntica en el centro. En el diseño, **Aplicar** pone la imagen nueva y la caja crece hacia los lados con la foto en su sitio, en un paso que se deshace.
- **Restaurar fotos:** en «Recortar, mejorar y ampliar», con la IA y **1x**, el botón dice **Restaurar con IA**: quita ruido y artefactos sin cambiar el tamaño.
- **Aún no disponibles:** imágenes desde texto, variaciones, elementos gráficos, asistencia de composición y sugerencias de diseño. No hay hoy un modelo que corra en el navegador de un equipo modesto con licencia clara para uso comercial; la app lo dice y no simula nada. No se usa ningún servicio de pago.

## Lo nuevo tras la Etapa 6, en corto

- **Eliminar en imágenes con transparencia:** si quitas algo de un PNG sin fondo (por ejemplo, tu propia marca de agua), lo que estaba sobre lo transparente queda transparente; ya no queda su silueta en negro. Sobre lo opaco se rellena como siempre. Vale con el relleno clásico y con IA, en el lienzo, la miniatura, el PNG y el `.noxara`.
- **Hacer transparente:** en «Eliminar objetos», además de **Rellenar** (clásico o con IA) puedes elegir **Hacer transparente**: borra lo seleccionado y deja el hueco vacío, con el borde suave de tu selección. Sirve en fotos opacas y en PNG. No descarga nada, se deshace con Ctrl + Z y «Restaurar lo eliminado» lo quita. La selección siempre la haces tú.
- **Recortar, mejorar y ampliar:** la herramienta de ampliar ahora también recorta. Pulsa **Recortar la foto** y dibuja el recuadro sobre la foto: arrástralo, usa sus tiradores, las flechas (Mayús para ir más rápido) o el dedo. Tienes proporciones rápidas (libre, original, 1:1, 4:5, 3:4, 16:9 y 9:16), campos con los píxeles exactos y **Quitar recorte**. Con **1x** solo recorta. Las resoluciones, los multiplicadores, las medidas propias, la memoria y el tiempo se calculan sobre la zona recortada, y con IA el límite de 2 MP también. Al aplicarlo a una imagen del diseño, su caja se ajusta a la zona recortada: queda donde estaba y a la misma escala (un marco o un fondo conservan su forma). Se deshace con Ctrl + Z.

## Lo nuevo de la Etapa 6, en corto

- **Dónde está:** en una foto del diseño, botón **Recortar, mejorar y ampliar** del panel (o herramienta **Ampliar** del modo foto). Como herramienta propia, en **Herramientas** o en **Inicio**, para una imagen de tu biblioteca o un archivo de tu computadora; también desde el menú de cada imagen de la Biblioteca.
- **Tamaño:** 1.5x, 2x, 3x o 4x (1024 × 1024 a 2x da 2048 × 2048; a 4x, 4096 × 4096), o **Medidas** propias con «Conservar la proporción». Si las medidas no tienen la proporción del original, eliges tú: **Recortar** (por el centro), **Ajustar** (cabe entera; relleno transparente, de un color o extendiendo los bordes) o **Deformar**.
- **Métodos tradicionales (sin IA):** vecino más cercano (pixel art), bilineal, bicúbica y Lanczos, hechos en tu computadora fuera del hilo principal, con avance y botón para cancelar.
- **Superresolución con IA:** el modelo Swin2SR (×4, Apache-2.0) se descarga una vez, solo si lo aceptas (51 MB, con su origen y licencia a la vista), o lo cargas desde tu disco. Reconstruye bordes y reduce ruido y artefactos de compresión; para 1.5x, 2x y 3x su resultado se reduce con Lanczos. Trabaja por teselas y es lento: en una gráfica integrada, unos 100 s por cada 256 × 256 px de entrada. Sin modelo, el botón te lleva a descargarlo; nunca simula un resultado.
- **Antes de ampliar** ves la resolución final, la memoria y el tiempo estimados, y la app te pide confirmar si puede agotar la memoria. Límites: hasta 32 megapíxeles y 16 384 px por lado; con IA, hasta 2 MP de entrada.
- **Comparar:** «Ajustar», «100 %» (un píxel de la imagen es un píxel de tu pantalla) y «200 %»; arrastra la imagen o usa las flechas, y mueve la división «Antes / Después» con el ratón o las flechas.
- **Aplicar:** guarda el resultado como imagen nueva en tu biblioteca. En el diseño, sustituye la foto conservando su caja y su edición (luz, color, filtro y, si el encuadre no cambió, recorte y máscara); se deshace con Ctrl + Z. Tu original no cambia. **Descargar PNG** da exactamente la medida pedida.

## Lo nuevo de la Etapa 5, en corto

- **Solo para fotos propias o con autorización.** La primera vez en cada proyecto la app te pide confirmarlo, y el aviso queda fijo en el panel. No la uses para quitar marcas de agua de bancos de imágenes ni de contenido de terceros: la app no detecta marcas por su cuenta; siempre eliges tú la zona.
- **Entrar:** en el modo foto, herramienta **Eliminar** del riel.
- **Seleccionar:** pincel (tamaño, dureza y precisión, que estabiliza el trazo), poligonal o rectangular, sumando o restando (Alt resta y Mayús suma mientras arrastras). «Ajustar bordes» expande, contrae o suaviza. Cada trazo se deshace por separado (Ctrl + Z / Ctrl + Y) y «Ver la selección» la muestra encima de la foto. Teclas: B, P y R eligen herramienta; `[` y `]` cambian el pincel; Supr quita la selección; Intro elimina.
- **Reconstruir:** **Clásico, sin IA** copia textura de alrededor con un algoritmo de parches en varias escalas (no descarga nada). **Inteligente, con IA** usa el modelo LaMa en tu computadora: la primera vez te muestra su tamaño (198 MB), su origen y su licencia (Apache-2.0) y solo se descarga si lo aceptas; también puedes cargar el archivo `.onnx` desde tu disco. Usa la tarjeta gráfica (WebGPU) si el navegador la ofrece; si no, el procesador, y avisa de que puede tardar.
- **Revisar:** verás el avance y podrás cancelar. Después, una vista previa con «Antes y después»: **Aceptar** la aplica (se deshace con Ctrl + Z) y **Descartar** la tira.
- **No destructivo:** tu archivo original no cambia. Lo eliminado se guarda aparte, dentro del proyecto, y el recorte, los ajustes, los filtros y la máscara siguen funcionando encima. «Restaurar lo eliminado» lo quita.
- **Los modelos de IA** se guardan en el almacenamiento privado de este navegador (no dentro de tus proyectos). Puedes ver y borrar cada uno en **Configuración → Modelos de IA**.

## Lo nuevo de la Etapa 4, en corto

- **Entrar:** doble clic en una foto (también dentro de un grupo), o «Editar foto» en el panel de una imagen, de un marco con foto o de un fondo de fotografía. **Listo** o Esc vuelven al diseño.
- **Herramientas** (riel de la izquierda): Ajustes, Recortar, Perspectiva y Máscara. Cada ajuste tiene su número editable y su botón para restablecerlo; «Restablecer todo» vuelve al original.
- **Recortar:** arrastra el recuadro o sus asas, o elígelos y usa las flechas (Mayús para ir más rápido). Lo que queda de la foto no se mueve en la página.
- **Máscara:** pinta para ocultar una zona o, si eliges «Aplicar los ajustes solo ahí», para limitar los ajustes a ella. Cada trazo se deshace por separado. `[` y `]` cambian el pincel.
- **Comparar:** mantén «Ver original» (o la tecla O) para ver el archivo sin tocar, o activa la vista dividida.
- **Todo es procesamiento clásico de imagen**, hecho en tu computadora, fuera del hilo principal. No es inteligencia artificial.
- Al exportar un PNG con fotos editadas verás el avance y podrás cancelarlo.

## Lo nuevo de la Etapa 3, en corto

- **Elementos:** en el riel del editor. Busca sin acentos («corazon», «flecha», «oferta»), filtra por clase y marca favoritos con la estrella. «Importar SVG editable» convierte un SVG en formas cuyos colores puedes cambiar.
- **Texto:** doble clic para escribir, también dentro de un grupo. Un texto curvo se escribe en el campo **Contenido** del panel.
- **Fuentes propias:** en el panel de un texto, «Importar fuente», o en la Biblioteca. Usa solo fuentes que tengas derecho a usar. Se guardan en este navegador, sirven en todos tus proyectos y viajan dentro del `.noxara` salvo que la propia fuente lo prohíba.
- **Fondos:** sin nada elegido, el panel muestra la página: color, degradado, textura, patrón, fotografía o una imagen tuya en mosaico.
- **Imágenes:** suelta un archivo sobre el lienzo (sobre un marco, lo llena) o pégalo con Ctrl + V.
- **Capas:** abre un grupo con la flecha para elegir, ocultar, bloquear, duplicar o reordenar sus hijos. Con Ctrl + clic eliges varias capas y las agrupas desde el encabezado del panel.

## Temas

Pulsa el engranaje y elige: NOXARA (el predeterminado), Grafito, Cielo, Vintage, Bosque, Océano, Atardecer, Vino, Papel, Menta, Rosa o Alto contraste. El cambio es inmediato, se recuerda al volver y se aplica en todas las pestañas abiertas.

Los temas solo cambian la app: tus diseños, la página del lienzo, las miniaturas y los PNG exportados nunca cambian. Los colores se definen en `src/theme/themes.ts`, y las pruebas miden que el texto se lea bien en todos los temas.

## Cómo arrancarla

Necesitas Node.js 22.12 o más reciente. Dentro de esta carpeta (`app/`):

```powershell
npm install
npm run dev
```

Después abre http://localhost:3000 en tu navegador.

## Comandos

| Comando | Para qué |
| --- | --- |
| `npm run dev` | Arranca la app en el puerto 3000 |
| `npm run build` | Compila la versión publicable en `dist/` |
| `npm run preview` | Sirve `dist/` para revisarla |
| `npm run test` | Ejecuta las pruebas |
| `npm run typecheck` | Revisa los tipos de TypeScript |

## Cómo probarla

- **Pruebas automáticas:** `npm run typecheck` y `npm run test` (Vitest: modelo, almacenamiento, exportación, temas y rutas). Deben quedar en verde antes de publicar.
- **A mano, en 5 minutos:** crea un diseño, añade texto, una forma y una foto; edita la foto; pon una animación de entrada; pulsa **Exportar PNG**; abre **Exportar en otro formato** y saca un JPG, un SVG y un MP4; presenta con ▶; guarda el `.noxara` y ábrelo desde Inicio.
- **La versión compilada:** `npm run build` y `npm run preview`; ábrela y repite lo anterior. Es la que se publica.
- **Navegadores:** se probó en Brave (Chromium) en Windows. Exportar video necesita WebCodecs (Chrome, Edge, Brave y Safari recientes); en Firefox el MP4 puede aparecer desactivado con su razón. En Firefox 160 el MP4 sale completo (H.264 Baseline) pero con sonido Opus, que algunos reproductores de Apple no leen: el diálogo lo avisa y propone WebM.

## Tus datos

Todo vive en IndexedDB, dentro del navegador que uses. Si borras los datos del sitio, se borran tus proyectos. Para guardar una copia o llevar un proyecto a otra computadora, usa "Guardar proyecto editable": crea un archivo `.noxara`, que solo abre NOXARA STUDIO. Para compartir o publicar tu diseño, usa "Exportar PNG".

El **buzón de quejas y sugerencias** es lo único que envía algo fuera: el tipo, tu mensaje, tu correo si lo escribes y la línea con la versión de la app y el navegador, al formulario de Google de la persona autora. Los mensajes que esperan conexión se guardan en este navegador (no en tus proyectos).

El editor guarda solo mientras trabajas y muestra el estado arriba. Cada 5 minutos de edición crea una versión que puedes restaurar desde la pestaña **Versiones** (se conservan las 30 más recientes). Las versiones se quedan en este navegador: no viajan en el archivo `.noxara`.

## Publicar

Al desplegar en Vercel, indica `app` como carpeta raíz del proyecto (comando de compilación `npm run build`, carpeta de salida `dist`). `vercel.json` ya redirige las rutas a la app y pone las cabeceras de la app instalable (`sw.js` y el manifiesto sin caché, `/assets/` con caché larga: sus nombres cambian en cada versión). La compilación escribe `dist/sw.js` (el service worker) con la lista de archivos de esa versión; en `npm run dev` no hay service worker. `.gitignore` deja fuera `node_modules`, `dist` y `.env`: no se suben a GitHub.

`dist/` pesa unos 31 MB. El archivo más grande es el motor de IA (`ort-wasm-simd-threaded.asyncify-*.wasm`, unos 26 MB): solo se descarga cuando alguien usa una herramienta de IA (abrir la app o el editor no lo pide). Los modelos no van dentro: se descargan desde Hugging Face solo cuando la persona lo acepta. Según la página de límites de Vercel (revisada el 2026-11-14), al desplegar con la CLI los archivos subidos pueden sumar hasta 100 MB en el plan gratuito (Hobby) y 1 GB en Pro: la app cabe con margen.
