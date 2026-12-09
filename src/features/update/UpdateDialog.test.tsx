// Prueba de humo de la ventana «Hay una nueva actualización» (versión 1.2.5).
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { releasePage, useUpdate } from './state';
import { UpdateDialog, UpdateDialogView } from './UpdateDialog';

const noop = () => undefined;

describe('ventana de actualización', () => {
  afterEach(() => useUpdate.setState({ offer: null, open: false, applying: false }));

  it('pregunta si actualizar, con Sí, No y «Ver qué hay de nuevo» a la versión en GitHub', () => {
    const html = renderToString(<UpdateDialogView offer={{ kind: 'desktop', version: '1.2.6' }} applying={false} notes={null} onYes={noop} onNo={noop} />);
    expect(html).toContain('Hay una nueva actualización');
    expect(html).toContain('1.2.6');
    expect(html).toContain('Sí, actualizar');
    expect(html).toContain('No, ahora no');
    expect(html).toContain('Ver qué hay de nuevo');
    expect(html).toContain(releasePage('1.2.6').replace(/&/g, '&amp;'));
    expect(html).toContain('se vuelve a abrir solo');
  });

  it('en la web dice que se recarga; sin versión no inventa número', () => {
    const html = renderToString(
      <UpdateDialogView offer={{ kind: 'web', version: null }} applying={false} notes={{ version: null, blocks: [{ kind: 'item', text: [{ kind: 'text', text: 'Algo nuevo' }] }] }} onYes={noop} onNo={noop} />,
    );
    expect(html).toContain('Algo nuevo');
    expect(html).toContain('Hay mejoras nuevas');
    expect(html).toContain('se recarga');
  });

  it('cerrada no pinta nada', () => {
    expect(renderToString(<UpdateDialog />)).toBe('');
  });

  it('el enlace va a la página de la versión', () => {
    expect(releasePage('1.2.6')).toBe('https://github.com/pedroeditsgrax1-cell/noxara-studio/releases/tag/v1.2.6');
    expect(releasePage(null)).toBe('https://github.com/pedroeditsgrax1-cell/noxara-studio/releases/latest');
  });
});
