// Precios por paquete de un producto (5 por $90, 10 por $160…): se usan en los pedidos en vez del mayoreo.
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { cleanPacks, packTotal, type PricePack } from '../../core/orders/pricing';
import { pedidos as tx } from '../../i18n/pedidos.es-MX';
import { Button, IconButton } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { TextField } from '../../ui/Field';
import { money } from './state';

interface Row {
  pieces: string;
  price: string;
}

const toNumber = (text: string) => Number(text.replace(',', '.'));

export function PacksDialog({ product, price, packs, onSave, onClose }: { product: string; price: number; packs: PricePack[]; onSave: (packs: PricePack[]) => void; onClose: () => void }) {
  const [rows, setRows] = useState<Row[]>(packs.length > 0 ? packs.map((pack) => ({ pieces: String(pack.pieces), price: String(pack.price) })) : [{ pieces: '', price: '' }]);
  const valid = cleanPacks(rows.map((row) => ({ pieces: toNumber(row.pieces), price: toNumber(row.price) })));
  const example = valid[0] ? valid[0].pieces + 2 : 0;

  const setRow = (index: number, change: Partial<Row>) => setRows((current) => current.map((row, at) => (at === index ? { ...row, ...change } : row)));

  return (
    <Dialog
      title={tx.packs.title(product)}
      onClose={onClose}
      footer={
        <div className="flex w-full flex-wrap items-center gap-2">
          <Button variant="ghost" onClick={() => onSave([])} disabled={packs.length === 0}>
            {tx.packs.clear}
          </Button>
          <span className="flex-1" />
          <Button variant="primary" onClick={() => onSave(valid)} data-guardar-paquetes="">
            {tx.packs.save}
          </Button>
        </div>
      }
    >
      <p className="text-sm text-muted">{tx.packs.lead(money(price))}</p>
      <ul className="mt-4 grid gap-3" data-paquetes="">
        {rows.map((row, index) => (
          <li key={index} className="flex items-end gap-3">
            <TextField className="w-28" label={tx.packs.pieces} inputMode="numeric" value={row.pieces} onChange={(event) => setRow(index, { pieces: event.target.value })} />
            <TextField className="w-32" label={tx.packs.price} inputMode="decimal" value={row.price} onChange={(event) => setRow(index, { price: event.target.value })} />
            <IconButton label={tx.packs.remove} onClick={() => setRows((current) => current.filter((_, at) => at !== index))}>
              <X size={16} aria-hidden />
            </IconButton>
          </li>
        ))}
      </ul>
      <Button className="mt-3" onClick={() => setRows((current) => [...current, { pieces: '', price: '' }])}>
        <Plus size={15} aria-hidden />
        {tx.packs.add}
      </Button>
      {example > 0 && <p className="mt-4 text-xs text-muted" data-ejemplo-paquete="">{tx.packs.example(example, money(packTotal(price, valid, example)))}</p>}
    </Dialog>
  );
}
