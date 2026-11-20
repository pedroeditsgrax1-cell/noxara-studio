// Las 12 herramientas de IA de la ficha (4.8) con su estado real. Las disponibles llevan a donde
// funcionan (sin duplicar lo que ya existe); las que no, dicen por qué. Ninguna aparenta funcionar.
import { paths } from '../../app/paths';
import { t } from '../../i18n/es-MX';

export type AiToolId = keyof typeof t.ai.tools;

export interface AiTool {
  id: AiToolId;
  name: string;
  detail: string;
  /** Dónde se usa. Sin destino: aún no disponible. */
  to?: string;
  /** Solo se usa dentro del editor, sobre una foto: el enlace lleva a los proyectos. */
  inEditor?: boolean;
  /** Modelo local que usa (para la etiqueta). */
  model?: string;
}

const tool = (id: AiToolId, extra: Omit<AiTool, 'id' | 'name' | 'detail'> = {}): AiTool => ({ id, name: t.ai.tools[id].name, detail: t.ai.tools[id].detail, ...extra });

export const AI_TOOLS: readonly AiTool[] = [
  tool('background', { to: paths.background, model: 'IS-Net' }),
  tool('expand', { to: paths.expand, model: 'LaMa' }),
  tool('fill', { to: paths.projects, inEditor: true, model: 'LaMa' }),
  tool('remove', { to: paths.projects, inEditor: true, model: 'LaMa' }),
  tool('upscale', { to: paths.upscaleAi, model: 'Swin2SR' }),
  tool('quality', { to: paths.upscaleAi, model: 'Swin2SR' }),
  tool('restore', { to: paths.restore, model: 'Swin2SR' }),
  tool('textToImage'),
  tool('variations'),
  tool('graphics'),
  tool('composition'),
  tool('suggestions'),
];
