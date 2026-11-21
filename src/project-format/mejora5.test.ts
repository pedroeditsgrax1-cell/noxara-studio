// Mejora, bloque 5: la caja de fondo y las palabras resaltadas viajan en el .noxara, y el kit de
// marca se guarda en el navegador (almacén de preferencias), fuera de los proyectos.
import { describe, expect, it } from 'vitest';
import type { TextObject } from '../core/document/model';
import { DEFAULT_BRAND_KIT } from '../core/brand/kit';
import { loadBrandKit, saveBrandKit } from '../storage/brand';
import { createProject, getDocument } from '../storage/projects';
import { makeDocument } from '../test/helpers';
import { importProjectBytes } from './import';
import { parseNoxara } from './read';
import { exportProject } from './write';

const styled: TextObject = {
  id: 'subtitulo',
  name: 'Subtítulo',
  type: 'text',
  x: 50,
  y: 900,
  width: 980,
  height: 60,
  rotation: 0,
  opacity: 1,
  locked: false,
  visible: true,
  shadow: null,
  text: 'Una palabra resaltada',
  fontFamily: 'Anton',
  fontSize: 48,
  fontWeight: 400,
  italic: false,
  underline: false,
  color: '#FFFFFF',
  align: 'center',
  lineHeight: 1.2,
  letterSpacing: 0,
  stroke: '#000000',
  strokeWidth: 6,
  gradient: null,
  curve: 0,
  box: { color: '#000000B3', padding: 0.35, radius: 0.25 },
  highlight: { color: '#FACC15', words: [2] },
};

describe('.noxara con estilos de subtítulo', () => {
  it('la caja de fondo y la palabra resaltada van y vuelven', async () => {
    const doc = makeDocument('Con subtítulo');
    doc.pages[0]!.objects.push(styled);
    const meta = await createProject(doc);
    const { blob } = await exportProject(meta.id);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(parseNoxara(bytes).document.schemaVersion).toBeGreaterThanOrEqual(12);
    const imported = await importProjectBytes(bytes);
    const copy = (await getDocument(imported.id))?.pages[0]?.objects[0] as TextObject;
    expect(copy.id).not.toBe('subtitulo');
    expect(copy.box).toEqual(styled.box);
    expect(copy.highlight).toEqual(styled.highlight);
  });
});

describe('kit de marca guardado', () => {
  it('sin guardar, el de omisión; guardado, vuelve igual', async () => {
    expect(await loadBrandKit()).toEqual(DEFAULT_BRAND_KIT);
    const kit = { colors: ['#1D3557', '#E63946'], fonts: { title: 'Anton', subtitle: 'Lora Variable', body: 'Inter Variable' }, logos: ['logo1'] };
    await saveBrandKit(kit);
    expect(await loadBrandKit()).toEqual(kit);
  });
});
