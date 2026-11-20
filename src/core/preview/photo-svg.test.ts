import { describe, expect, it } from 'vitest';
import type { ImageObject, NoxaraDocument } from '../document/model';
import { imageKey } from '../photo/keys';
import { neutralEdit } from '../photo/types';
import { renderPageSvg } from './svg';

const base = { name: 'foto', x: 0, y: 0, width: 100, height: 50, rotation: 0, opacity: 1, locked: false, visible: true, shadow: null };

function docWith(image: ImageObject): NoxaraDocument {
  return {
    schemaVersion: 4,
    id: 'd',
    name: 'd',
    kind: 'custom',
    width: 200,
    height: 200,
    unit: 'px',
    dpi: 72,
    createdAt: 0,
    updatedAt: 0,
    pages: [{ id: 'p', name: 'p', background: { type: 'solid', color: '#FFFFFF' }, objects: [image], guides: [], transition: { type: 'none', duration: 600 }, notes: '' }],
  };
}

describe('miniatura de una foto editada', () => {
  it('usa la versión procesada de esa edición y no la original', () => {
    const edit = { ...neutralEdit(), flipX: true };
    const image: ImageObject = { ...base, id: 'i', type: 'image', src: 'asset:foto', fit: 'contain', edit };
    const hrefs = new Map([
      ['foto', 'data:image/webp;base64,ORIGINAL'],
      [imageKey('asset:foto', edit), 'data:image/webp;base64,EDITADA'],
    ]);
    const doc = docWith(image);
    const svg = renderPageSvg(doc, doc.pages[0]!, { assetHrefs: hrefs });
    expect(svg).toContain('EDITADA');
    expect(svg).not.toContain('ORIGINAL');
  });

  it('sin edición (o con una neutra) sigue usando el original', () => {
    const image: ImageObject = { ...base, id: 'i', type: 'image', src: 'asset:foto', fit: 'contain', edit: neutralEdit() };
    const doc = docWith(image);
    const svg = renderPageSvg(doc, doc.pages[0]!, { assetHrefs: new Map([['foto', 'data:image/webp;base64,ORIGINAL']]) });
    expect(svg).toContain('ORIGINAL');
  });
});
