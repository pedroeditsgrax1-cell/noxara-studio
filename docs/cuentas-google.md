# Inicio de sesión con Google (versión 1.2.2)

Noxara pide entrar **con Google** o **como invitado**. Para que funcione hace falta un
«ID de cliente» de Google. Es gratis y no es secreto (Google lo muestra en cada inicio de sesión).
Mientras `GOOGLE_CLIENT_ID` esté vacío en `src/config/google.ts`, Noxara funciona como antes, sin pantalla de cuentas.

## Crear el ID de cliente (una sola vez, unos 10 minutos)
1. Entra a https://console.cloud.google.com con tu cuenta de Google y crea un proyecto llamado **Noxara Studio**.
2. Ve a **Google Auth Platform** (o «APIs y servicios → Pantalla de consentimiento de OAuth»):
   - Nombre de la app: **NOXARA STUDIO**; correo de asistencia: el tuyo.
   - Público: **Externo**.
   - Datos de contacto: tu correo. Acepta las condiciones y crea.
3. En **Público**, pulsa **Publicar app** (pasa de «Prueba» a «En producción»). Si no, solo podrán
   entrar las cuentas que agregues como «usuarios de prueba». Noxara solo pide nombre, correo y foto,
   así que Google no exige verificación.
4. En **Clientes**, pulsa **Crear cliente**:
   - Tipo: **Aplicación web**. Nombre: **Noxara web**.
   - **Orígenes autorizados de JavaScript**, agrega:
     - `https://noxara-studio.vercel.app`
     - `http://localhost:5173` y `http://localhost:4173` (para probar en tu computadora)
     - La dirección de vista previa de Vercel de la rama, si quieres probar antes de publicar.
   - No hace falta poner «URI de redireccionamiento».
5. Copia el **ID de cliente** (termina en `.apps.googleusercontent.com`) y pégalo en
   `src/config/google.ts`, en `GOOGLE_CLIENT_ID`.

## Cómo funciona
- **Con Google:** los proyectos se guardan en esa computadora, en un espacio propio de cada cuenta.
  La primera cuenta que entra se queda con los proyectos que ya había.
- **Invitado:** un espacio aparte que se borra al cerrar Noxara.
- **App de escritorio:** abre la web en el navegador para elegir la cuenta y la recibe en el mismo equipo.
- Noxara nunca ve la contraseña: la revisa Google.

## Copia de seguridad en Google Drive (versión 1.2.5)

Noxara puede guardar la copia de seguridad en el Google Drive de cada persona. Usa el permiso `https://www.googleapis.com/auth/drive.file`, el más limitado: solo deja ver y cambiar los archivos que la propia Noxara crea (la carpeta «NOXARA STUDIO - copias»), no el resto del Drive.

Para que funcione hay que activar una vez la API de Drive en el mismo proyecto de Google Cloud del ID de cliente:

1. Abre [console.cloud.google.com](https://console.cloud.google.com) con la cuenta del proyecto y elige el proyecto de Noxara.
2. Ve a **APIs y servicios → Biblioteca**, busca **Google Drive API** y pulsa **Habilitar**.
3. En **APIs y servicios → Pantalla de consentimiento de OAuth → Acceso a los datos** (o «Permisos»), pulsa **Agregar o quitar permisos**, marca `.../auth/drive.file` y guarda. Es un permiso «no sensible», así que no necesita verificación de Google.

Si falta el paso 2, Noxara avisa: «Falta activar la API de Google Drive».
