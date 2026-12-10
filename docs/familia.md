# NOXARA solo para la familia

La web (y la app de Android, que abre esa misma web) pide una **clave familiar** antes de mostrar la app.
La revisa el servidor de Vercel (`middleware.ts`), así que sin la clave no sale ni la página ni el código de la app.

## Activarla (una sola vez)

1. Entra a [vercel.com](https://vercel.com), abre el proyecto **noxara-studio** y ve a **Settings → Environment Variables**.
2. Agrega la variable `NOXARA_CLAVE_FAMILIAR` con la clave que quieras (8 letras o más; mejor una frase).
   Márcala para **Production** (y **Preview** si quieres probarla antes en una vista previa).
3. Ve a **Deployments**, abre el último de producción y pulsa **Redeploy** para que tome la variable.
4. Abre la web: pide la clave. Escríbela una vez en cada equipo; dura un año.

Mientras la variable no exista, la web sigue abierta como antes.

## Día a día

- **Agregar a alguien de la familia:** dale la clave.
- **Sacar a todos (por ejemplo, si la clave se compartió de más):** cambia la clave en Vercel y vuelve a publicar.
  Todos los equipos la vuelven a pedir.
- **Qué queda abierto:** `/api/tally` (ya pide su propia llave de Tally y la usa la app de Windows), las páginas
  de privacidad y condiciones (Google las pide para el inicio de sesión) y los iconos.
- Quien abrió Noxara antes sin clave pierde su copia guardada la próxima vez que su navegador busque una
  versión nueva. Sus proyectos (guardados en su propio equipo) no se tocan.
- La app de Windows no pasa por esta puerta: trae la app adentro y funciona sin internet.
