// Calculadora de precio y ganancia, y los diseños de stock para rellenar huecos.
import { useMemo, useState } from 'react';
import { priceFor, type CostSettings } from '../../core/orders/pricing';
import { PRODUCTS, type ProductId } from '../../core/orders/products';
import { perSheet } from '../../core/orders/sheets';
import { pedidos as tx } from '../../i18n/pedidos.es-MX';
import { toastError } from '../../state/toasts';
import type { BusinessSettings } from '../../storage/orders';
import { Button } from '../../ui/Button';
import { DesignPicker } from './DesignPicker';
import { PacksDialog } from './PacksDialog';
import { money, storeBusiness, useOrders } from './state';

const numberOr = (text: string, fallback: number) => {
  const value = Number(text.replace(',', '.'));
  return Number.isFinite(value) && value >= 0 ? value : fallback;
};

function Money({ label, value, onChange, data }: { label: string; value: number; onChange: (value: number) => void; data?: string }) {
  const [text, setText] = useState(String(value));
  return (
    <input
      aria-label={label}
      inputMode="decimal"
      className="w-full min-h-9 border border-control bg-field px-2 text-sm text-content"
      value={text}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => {
        const next = numberOr(text, value);
        setText(String(next));
        if (next !== value) onChange(next);
      }}
      data-precio={data}
    />
  );
}

export function PricesPanel() {
  const business = useOrders((state) => state.business);
  const [stockFor, setStockFor] = useState<ProductId | null>(null);
  const [packsFor, setPacksFor] = useState<ProductId | null>(null);
  const per = useMemo(() => new Map(PRODUCTS.map((product) => [product.id, perSheet(product)])), []);

  const save = (next: BusinessSettings) => void storeBusiness(next).catch(toastError);
  const setCost = (key: keyof CostSettings, value: number) => save({ ...business, costs: { ...business.costs, [key]: value } });
  const setProduct = (id: ProductId, change: Partial<BusinessSettings['products'][ProductId]>) =>
    save({ ...business, products: { ...business.products, [id]: { ...business.products[id], ...change } } });

  const costFields: { key: keyof CostSettings; label: string }[] = [
    { key: 'sheetCost', label: tx.prices.sheetCost },
    { key: 'inkPerSheet', label: tx.prices.ink },
    { key: 'marginPercent', label: tx.prices.margin },
    { key: 'wholesaleFrom', label: tx.prices.wholesaleFrom },
    { key: 'wholesaleDiscount', label: tx.prices.wholesaleDiscount },
  ];

  return (
    <div className="grid gap-8" data-precios="">
      <section>
        <h2 className="mb-3 text-base font-semibold">{tx.prices.costsTitle}</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {costFields.map((field) => (
            <label key={field.key} className="text-xs font-medium text-muted">
              <span className="mb-1.5 block">{field.label}</span>
              <Money label={field.label} value={business.costs[field.key]} onChange={(value) => setCost(field.key, value)} data={field.key} />
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">{tx.prices.note}</p>
      </section>

      <section>
        <h2 className="mb-3 text-base font-semibold">{tx.prices.productsTitle}</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[52rem] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="py-2 pr-3 font-medium">&nbsp;</th>
                <th className="py-2 pr-3 font-medium">{tx.prices.perSheet}</th>
                <th className="w-28 py-2 pr-3 font-medium">{tx.prices.extra}</th>
                <th className="py-2 pr-3 font-medium">{tx.prices.cost}</th>
                <th className="py-2 pr-3 font-medium">{tx.prices.suggested}</th>
                <th className="w-28 py-2 pr-3 font-medium">{tx.prices.price}</th>
                <th className="py-2 pr-3 font-medium">{tx.prices.profit}</th>
                <th className="py-2 pr-3 font-medium">{tx.prices.wholesale}</th>
                <th className="py-2 pr-3 font-medium">{tx.prices.packs}</th>
                <th className="py-2 font-medium">{tx.prices.stockTitle}</th>
              </tr>
            </thead>
            <tbody>
              {PRODUCTS.map((product) => {
                const prices = business.products[product.id];
                const result = priceFor(business.costs, per.get(product.id) ?? 0, prices.extraCost, prices.price);
                const stock = business.stock[product.id] ?? [];
                return (
                  <tr key={product.id} className="border-b border-line" data-producto={product.id}>
                    <td className="py-2 pr-3 font-medium">{product.name}</td>
                    <td className="py-2 pr-3">{per.get(product.id)}</td>
                    <td className="py-2 pr-3">
                      <Money key={`e${prices.extraCost}`} label={`${tx.prices.extra} · ${product.name}`} value={prices.extraCost} onChange={(extraCost) => setProduct(product.id, { extraCost })} />
                    </td>
                    <td className="py-2 pr-3" data-costo="">{money(result.unitCost)}</td>
                    <td className="py-2 pr-3 text-muted">{money(result.suggested)}</td>
                    <td className="py-2 pr-3">
                      <Money key={`p${prices.price}`} label={`${tx.prices.price} · ${product.name}`} value={prices.price} onChange={(price) => setProduct(product.id, { price })} />
                    </td>
                    <td className="py-2 pr-3 font-medium" data-ganancia="">{money(result.profit)}</td>
                    <td className="py-2 pr-3 text-muted">{(prices.packs?.length ?? 0) > 0 ? '—' : money(result.wholesale)}</td>
                    <td className="py-2 pr-3">
                      <Button className="min-h-9 px-3" onClick={() => setPacksFor(product.id)} data-paquetes-producto="">
                        {tx.prices.packsCount(prices.packs?.length ?? 0)}
                      </Button>
                    </td>
                    <td className="py-2">
                      <Button className="min-h-9 px-3" onClick={() => setStockFor(product.id)}>
                        {tx.prices.stockCount(stock.length)}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted">{tx.prices.packsLead}</p>
        <p className="mt-1 text-xs text-muted">{tx.prices.stockLead}</p>
      </section>
      {packsFor && (
        <PacksDialog
          product={PRODUCTS.find((product) => product.id === packsFor)?.name ?? ''}
          price={business.products[packsFor].price}
          packs={business.products[packsFor].packs ?? []}
          onClose={() => setPacksFor(null)}
          onSave={(packs) => {
            const current = business.products[packsFor];
            const next = packs.length > 0 ? { price: current.price, extraCost: current.extraCost, packs } : { price: current.price, extraCost: current.extraCost };
            save({ ...business, products: { ...business.products, [packsFor]: next } });
            setPacksFor(null);
          }}
        />
      )}
      {stockFor && (
        <DesignPicker
          initial={(business.stock[stockFor] ?? []).map((design) => design.projectId)}
          onClose={() => setStockFor(null)}
          onPick={(projects) => {
            save({ ...business, stock: { ...business.stock, [stockFor]: projects.map((project) => ({ projectId: project.id, page: 0 })) } });
            setStockFor(null);
          }}
        />
      )}
    </div>
  );
}
