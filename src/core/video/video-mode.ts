// «Modo video» (mejora, bloque 7). Puro: ¿es un proyecto de video? Formato de video, o con clips de
// video o de audio. Entonces el editor abre primero lo de video.
import { walkObjects, type NoxaraDocument } from '../document/model';

export function isVideoProject(doc: Pick<NoxaraDocument, 'kind' | 'pages' | 'audio'>): boolean {
  if (doc.kind === 'video') return true;
  if ((doc.audio ?? []).length > 0) return true;
  let found = false;
  for (const page of doc.pages) walkObjects(page.objects, (object) => {
    if (object.type === 'video') found = true;
  });
  return found;
}
