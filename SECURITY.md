# Seguridad

## Cómo reportar un problema

Si encuentras una falla de seguridad (por ejemplo, algo que deje ver datos de otra persona, saltarse la clave de Pedidos o hacer que la app ejecute código ajeno), **no la publiques en un issue**. Repórtala en privado desde la pestaña [Security → Report a vulnerability](https://github.com/pedroeditsgrax1-cell/noxara-studio/security/advisories/new) del repositorio.

Si esa opción no te aparece, escribe por el **buzón de quejas y sugerencias** dentro de la app (Configuración) pidiendo un contacto privado, sin dar detalles de la falla.

Incluye qué versión usas (Configuración → Acerca de), los pasos para verlo y qué podría hacer alguien con esa falla. Se contesta lo antes posible y se avisa cuando quede arreglado.

## Qué datos maneja Noxara

- **Proyectos, Biblioteca, pedidos y precios:** se guardan solo en el equipo de la persona (IndexedDB del navegador o de la app). No hay un servidor de Noxara que los reciba.
- **Cuenta de Google:** solo sirve para separar los proyectos de cada cuenta en ese equipo. Noxara nunca ve la contraseña.
- **Clave secreta de Pedidos:** no se guarda tal cual, solo una huella PBKDF2-SHA256 con sal al azar.
- **Pedidos en línea (opcional):** la llave de Tally se guarda en la cuenta de Noxara de ese equipo y viaja solo hacia la función `api/tally.ts`, que la pasa a Tally y no guarda nada.
- **Conector de IA (opcional):** escucha solo en `127.0.0.1` (la misma computadora).

## Versiones con soporte

Se arregla siempre la versión más nueva. La web y la app de Android se actualizan solas; la app de Windows también se actualiza al abrirla.
