// Miniatura de un proyecto. Desde la Etapa 2 la guardada ya trae sus imágenes.
// El cálculo de aquí solo es el respaldo de proyectos que aún no se han vuelto a guardar.
import { useEffect, useState } from 'react';
import { getDocument } from '../../storage/projects';
import type { ProjectMeta } from '../../storage/types';
import { Thumb } from '../../ui/Bits';
import { buildThumbnail } from './thumbnails';

const cache = new Map<string, string>();
// De una en una: una galería llena no debe decodificar todas las fotos a la vez.
let queue: Promise<unknown> = Promise.resolve();

function needsRebuild(project: ProjectMeta): boolean {
  return project.assetIds.length > 0 && !project.thumbnail.includes('<image');
}

export function ProjectThumb({ project, className }: { project: ProjectMeta; className?: string }) {
  const legacy = needsRebuild(project);
  const key = `${project.id}:${project.updatedAt}`;
  const [loaded, setLoaded] = useState(() => cache.get(key));

  useEffect(() => {
    if (!legacy) return;
    const cached = cache.get(key);
    setLoaded(cached);
    if (cached) return;
    let current = true;
    const job = queue.then(async () => {
      // Si un recurso no se puede leer, queda la miniatura guardada.
      const doc = await getDocument(project.id).catch(() => undefined);
      const svg = doc ? await buildThumbnail(doc).catch(() => project.thumbnail) : project.thumbnail;
      cache.set(key, svg);
      if (current) setLoaded(svg);
    });
    queue = job;
    return () => {
      current = false;
    };
  }, [legacy, key, project]);

  if (!legacy) return <Thumb svg={project.thumbnail} className={className} />;
  return loaded ? <Thumb svg={loaded} className={className} /> : null;
}
