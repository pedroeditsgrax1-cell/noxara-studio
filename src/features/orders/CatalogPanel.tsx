// Catálogo de un clic: producto + diseños → una imagen con todos, su nombre y su precio.
import { Download, Images } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CATALOG_DEFAULTS } from '../../core/orders/catalog';
import { PRODUCTS, productById, type ProductId } from '../../core/orders/products';
import { pedidos as tx } from '../../i18n/pedidos.es-MX';
import { ensureBrandLoaded, useBrand } from '../../state/brand';
import { toastError, toastSuccess } from '../../state/toasts';
import type { ProjectMeta } from '../../storage/types';
import { Button } from '../../ui/Button';
import { SelectField, TextField, Toggle } from '../../ui/Field';
import { downloadBlob } from '../../ui/download';
import { ProjectThumb } from '../projects/ProjectThumb';
import { drawCatalog } from './catalog-image';
import { DesignPicker } from './DesignPicker';
import { money, useOrders } from './state';

export function CatalogPanel() {
  const business = useOrders((state) => state.business);
  const kit = useBrand((state) => state.kit);
  const [title, setTitle] = useState(tx.catalog.headingDefault);
  const [product, setProduct] = useState<ProductId>('pin44');
  const [designs, setDesigns] = useState<ProjectMeta[]>([]);
  const [mockup, setMockup] = useState(true);
  const [showPrice, setShowPrice] = useState(true);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => ensureBrandLoaded(), []);

  const make = async () => {
    setBusy(true);
    try {
      const chosen = productById(product);
      const blob = await drawCatalog(designs, {
        title: title.trim() || tx.catalog.headingDefault,
        product: chosen,
        price: showPrice ? tx.catalog.price(money(business.products[product].price)) : null,
        mockup,
        colors: { background: kit.colors[0] ?? CATALOG_DEFAULTS.background, accent: kit.colors[1] ?? CATALOG_DEFAULTS.accent },
        fonts: { title: kit.fonts.title, body: kit.fonts.body },
      });
      downloadBlob(blob, `${(title.trim() || tx.catalog.headingDefault).replace(/[^\p{L}\p{N} ._-]/gu, '')}.png`);
      toastSuccess(tx.catalog.done);
    } catch (error) {
      toastError(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="grid gap-4" data-catalogo="">
      <div>
        <h2 className="text-base font-semibold">{tx.catalog.title}</h2>
        <p className="mt-1 text-sm text-muted">{tx.catalog.lead}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label={tx.catalog.heading} value={title} onChange={(event) => setTitle(event.target.value)} />
        <SelectField label={tx.catalog.product} value={product} onChange={(event) => setProduct(event.target.value as ProductId)}>
          {PRODUCTS.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.name}
            </option>
          ))}
        </SelectField>
      </div>
      <div className="grid gap-2">
        {productById(product).shape === 'circle' && <Toggle label={tx.catalog.mockup} checked={mockup} onChange={setMockup} />}
        <Toggle label={tx.catalog.showPrice} checked={showPrice} onChange={setShowPrice} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => setPicking(true)}>
          <Images size={15} aria-hidden />
          {tx.catalog.choose}
        </Button>
        <span className="text-sm text-muted">{tx.catalog.chosen(designs.length)}</span>
      </div>
      {designs.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {designs.map((project) => (
            <li key={project.id} className="size-16 bg-raised" title={project.name}>
              <ProjectThumb project={project} className="size-full object-contain" />
            </li>
          ))}
        </ul>
      )}
      <div>
        <Button variant="primary" disabled={busy || designs.length === 0} onClick={() => void make()} data-hacer-catalogo="">
          <Download size={15} aria-hidden />
          {tx.catalog.make}
        </Button>
      </div>
      {picking && (
        <DesignPicker
          initial={designs.map((project) => project.id)}
          onClose={() => setPicking(false)}
          onPick={(picked) => {
            setDesigns(picked);
            setPicking(false);
          }}
        />
      )}
    </section>
  );
}
