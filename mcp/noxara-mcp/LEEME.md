# Conector MCP de NOXARA STUDIO

Deja que cualquier app de IA compatible con **MCP** (Claude Desktop, Claude Code, Cursor, VS Code,
LM Studio…) cree y edite diseños en Noxara, en la web o en la app de escritorio.

```
App de IA  ⇄  server.cjs (este conector)  ⇄  ws://127.0.0.1:8765  ⇄  Noxara
```

- **Sin dependencias:** solo Node 18 o más nuevo. Claude Desktop ya trae su propio Node.
- **Privado:** solo escucha en `127.0.0.1` y solo acepta conexiones de Noxara
  (la web publicada, la app de escritorio `app://` y `localhost` para desarrollo).

## 1 · Encender el permiso en Noxara
**Configuración → Conexión con IA (MCP) → «Permitir que una app de IA use Noxara».**
También se enciende abriendo la app con `?ia=on` al final de la dirección (y se apaga con `?ia=off`).

## 2 · Instalar el conector

### Claude Desktop (lo más fácil)
Doble clic en **`noxara.mcpb`**, o en Claude Desktop:
**Configuración → Extensiones → Ajustes avanzados → Instalar extensión…** y elige el archivo.

### Cualquier otra app (necesita Node instalado)
Usa la ruta completa de `server.cjs` en tu computadora.

- **Claude Desktop sin .mcpb**, **Cursor** (`~/.cursor/mcp.json`) y **LM Studio** (`mcp.json`):
  ```json
  { "mcpServers": { "noxara": { "command": "node", "args": ["C:\\ruta\\a\\mcp\\noxara-mcp\\server.cjs"] } } }
  ```
- **VS Code** (`.vscode/mcp.json`):
  ```json
  { "servers": { "noxara": { "type": "stdio", "command": "node", "args": ["C:\\ruta\\a\\mcp\\noxara-mcp\\server.cjs"] } } }
  ```
- **Claude Code:** `claude mcp add noxara -- node C:\ruta\a\mcp\noxara-mcp\server.cjs`

Puerto distinto: agrega `"env": { "NOXARA_PORT": "8766" }` y pon el mismo número en
Configuración de Noxara. Otra dirección de Noxara (tu propio dominio): `"NOXARA_ORIGINS": "https://midominio.com"`.

## 3 · Probar
Con Noxara abierta y la app de IA abierta, en Configuración de Noxara debe decir **«Conectado con …»**.
Pide, por ejemplo: *«Usa noxara_estado»* o *«Crea en Noxara una carta de 52 × 75 mm a 300 ppp con
fondo morado y el texto GOJO, y muéstrame cómo quedó»*.

Para ver si el conector está corriendo, abre `http://127.0.0.1:8765` en el navegador.

## Herramientas
| | |
|---|---|
| `noxara_guia` | Cómo describir objetos (medidas en píxeles, tipos, fuentes). |
| `noxara_estado` | Si Noxara está conectada y qué proyecto, página y selección tiene abiertos. |
| `noxara_listar_proyectos` · `noxara_resumen` · `noxara_leer_pagina` | Leer proyectos y páginas. |
| `noxara_ver_pagina` | Imagen de una página: la IA puede mirar lo que hizo. |
| `noxara_crear_proyecto` · `noxara_abrir_proyecto` | Crear y abrir diseños. |
| `noxara_agregar_objetos` · `noxara_editar_objeto` · `noxara_eliminar_objetos` · `noxara_ordenar_objeto` | Textos, formas, líneas, vectores, marcos y grupos. |
| `noxara_agregar_pagina` · `noxara_cambiar_pagina` · `noxara_eliminar_pagina` | Páginas, fondos y duplicados. |
| `noxara_exportar_proyecto` · `noxara_importar_archivo` | Archivos `.noxara` en tu computadora. |

Si el proyecto está abierto en el editor, los cambios se ven al momento y se deshacen con **Ctrl+Z**.
Las fotos se agregan desde la Biblioteca de Noxara (el conector no crea imágenes).

## Rehacer `noxara.mcpb`
Es un `.zip` con `manifest.json`, `server.cjs` e `icon.png` en la raíz, renombrado a `.mcpb`.
También sirve `npx @anthropic-ai/mcpb pack mcp/noxara-mcp noxara.mcpb`.
Sube la versión nueva a **Releases** de GitHub: el enlace «Descargar el conector» de Configuración apunta ahí.

## Si no conecta
- **Chrome / Edge / Brave** pueden preguntar si la página puede usar la **red local**: acepta.
  En Brave, si no aparece la pregunta, baja los Escudos para el sitio.
- **Safari** no deja que una página https hable con `127.0.0.1`: usa otro navegador o la app de escritorio.
- **Varias copias del conector** (Claude Desktop con Cowork o Code, o dos apps de IA a la vez): la primera escucha en el puerto y las demás le pasan sus peticiones. No hay que hacer nada.
- Registros: Claude Desktop → Configuración → Desarrollador; en Noxara, la consola (F12).
