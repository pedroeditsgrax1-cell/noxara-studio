// Catálogo de herramientas de la ficha. Los textos están en i18n;
// aquí solo se añade el destino de lo que ya funciona.
import { paths } from '../../app/paths';
import { t } from '../../i18n/es-MX';

export interface ToolEntry {
  name: string;
  detail: string;
  to?: string;
}

export interface ToolStage {
  stage: number;
  title: string;
  tools: ToolEntry[];
}

/** Última etapa construida: lo que en ella no tiene destino es «aún no disponible», no «llega después». */
export const CURRENT_STAGE = 10;

const STAGE_ONE_LINKS = [paths.create, paths.projects, paths.templates, paths.library, paths.projects];
// Las herramientas del editor se usan dentro de un proyecto.
const STAGE_TWO_LINKS = [paths.create, paths.projects, paths.projects, paths.projects];
const STAGE_THREE_LINKS = [paths.projects, paths.projects, paths.projects, paths.projects, paths.library];
// La edición de foto se abre desde una imagen del editor.
const STAGE_FOUR_LINKS = [paths.projects, paths.projects, paths.projects, paths.projects];
// Eliminar objetos también se abre desde una foto del editor (modo foto, herramienta «Eliminar»).
const STAGE_FIVE_LINKS = [paths.projects, paths.projects, paths.projects];
// Recortar, mejorar y ampliar tiene pantalla propia; también se abre desde una foto del editor.
const STAGE_SIX_LINKS = [paths.upscale, paths.upscale, paths.upscale, paths.upscale];
// El apartado de IA, sus dos pantallas propias y la restauración; generar y sugerir aún no existen.
const STAGE_SEVEN_LINKS = [paths.aiTools, paths.background, paths.expand, paths.restore];
// Páginas, fondos, presentación y exportar se usan dentro de un proyecto; las plantillas propias
// están en Plantillas.
const STAGE_EIGHT_LINKS = [paths.projects, paths.projects, paths.projects, paths.templates, paths.projects];
// Animar y la línea de tiempo están en el editor; el audio y el video se importan en la biblioteca.
const STAGE_NINE_LINKS = [paths.projects, paths.projects, paths.library];
// Exportar se hace desde un proyecto; el PDF con texto seleccionable aún no existe.
const STAGE_TEN_LINKS = [paths.projects, paths.projects, paths.projects];
const STAGE_LINKS: readonly (readonly string[])[] = [
  STAGE_ONE_LINKS,
  STAGE_TWO_LINKS,
  STAGE_THREE_LINKS,
  STAGE_FOUR_LINKS,
  STAGE_FIVE_LINKS,
  STAGE_SIX_LINKS,
  STAGE_SEVEN_LINKS,
  STAGE_EIGHT_LINKS,
  STAGE_NINE_LINKS,
  STAGE_TEN_LINKS,
];

export const TOOL_STAGES: readonly ToolStage[] = t.tools.stages.map((stage, index) => ({
  stage: index + 1,
  title: stage.title,
  tools: stage.tools.map(([name, detail], toolIndex) => ({
    name,
    detail,
    to: STAGE_LINKS[index]?.[toolIndex],
  })),
}));
