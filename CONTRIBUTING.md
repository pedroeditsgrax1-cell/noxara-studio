# Cómo colaborar con NOXARA STUDIO

¡Gracias por querer ayudar! Todo el proyecto está en español de México, así que los textos de la app, los comentarios del código y los mensajes de los cambios van en español.

## Antes de empezar

- **¿Encontraste un error o tienes una idea?** Abre un [issue](https://github.com/pedroeditsgrax1-cell/noxara-studio/issues) y explica qué pasó o qué te gustaría, con pasos para verlo y una captura si se puede.
- **¿Es un problema de seguridad?** No abras un issue: sigue [SECURITY.md](SECURITY.md).
- Para cambios grandes, abre primero un issue para platicarlo y no trabajar de más.

## Preparar tu equipo

Necesitas [Node.js 24](https://nodejs.org) o más nuevo.

```bash
git clone https://github.com/pedroeditsgrax1-cell/noxara-studio.git
cd noxara-studio
npm ci
npm run dev        # abre la app en http://localhost:5173
```

Antes de mandar tu cambio, revisa que todo pase:

```bash
npx tsc --noEmit   # tipos
npx vitest run     # pruebas
npx vite build     # que se pueda armar
```

## Reglas de la casa

1. **Nada de copiar de otras apps.** Noxara es original (método de sala limpia, ver [LEGAL.md](LEGAL.md)): no copies código, textos, iconos, imágenes ni sonidos de Canva, CapCut, Microsoft Office ni de nadie más.
2. **Solo piezas con licencia libre compatible con GPL-3.0** (MIT, BSD, ISC, Apache-2.0, OFL para tipografías…). Si agregas una, anótala en la tabla de [LEGAL.md](LEGAL.md).
3. **Colores solo con los tokens del tema** (`--color-*`): una prueba revisa que no haya colores escritos a mano en la interfaz.
4. **Tus cambios llevan pruebas** cuando tocan lógica (carpetas `src/core/` y `*.test.ts`).
5. **Privacidad primero:** los proyectos de la gente no salen de su equipo. Si algo tiene que conectarse a internet, explícalo en la política de privacidad (`public/privacidad.html`).
6. **Textos claros y en español**, sin tecnicismos innecesarios: la app la usan personas que no son programadoras.

## Mandar tu cambio

1. Haz un *fork* y crea una rama con un nombre corto (`arreglo-exportar-pdf`).
2. Haz commits pequeños con mensajes en español que digan qué cambia.
3. Abre un *pull request* explicando qué hiciste y cómo probarlo.
4. GitHub corre las pruebas solo. Cuando pasen y se revise, se junta con `main`, y al subir de versión se publica para todos.

Al mandar un cambio aceptas que se publique bajo la licencia del proyecto, [GPL-3.0-o-posterior](LICENSE).

## Trato

Se respetuoso y amable. No se aceptan insultos, acoso ni discriminación de ningún tipo.
