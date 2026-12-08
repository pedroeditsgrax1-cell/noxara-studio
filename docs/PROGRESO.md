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

### Pendiente
- [ ] Probar en la vista previa: cerrar sesión, modo invitado y el aviso de invitado.
- [ ] La app de escritorio solo se puede probar después de publicar la 1.2.2 (abre la web publicada).
- [ ] Siguientes mejoras de la 1.2.2: las elige la persona del plan «Noxara - Plan de mejoras.pdf» (36 mejoras numeradas).
- [ ] PR #6 (portada para la verificación de marca de Google): en espera; solo si la persona quiere el logo en la ventana de Google.

### Siguiente paso
Esperar a que la persona diga qué mejora sigue en la 1.2.2.

## Cómo se trabaja en este proyecto
- Cada cambio va en una rama y un pull request. La persona da «Merge» desde GitHub.
- Al juntar con `main` un cambio de versión (`package.json`), GitHub publica en Releases el instalador y `noxara.mcpb`.
- Antes de subir: revisar sintaxis; GitHub corre tipos, pruebas, compilación y el instalador.
- Explicarle todo a la persona en español sencillo, paso a paso.
