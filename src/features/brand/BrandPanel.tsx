// Kit de marca (mejora, bloque 5): colores, tipografías de título, subtítulo y cuerpo, y logos
// propios. Se guarda en el navegador y se aplica con un clic. Va en su propio trozo.
import { Plus, Upload, WandSparkles, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { FONT_ROLES, addBrandColor, documentColors, removeBrandColor, type FontRole } from '../../core/brand/kit';
import { isFontMime, isImageMime } from '../../core/assets/types';
import { DESIGN_DEFAULTS } from '../../core/document/defaults';
import { fontFamilyFor } from '../../core/document/model';
import { FONT_CATALOG } from '../../fonts/catalog';
import { ensureFamily } from '../../fonts/registry';
import { t } from '../../i18n/es-MX';
import { addBrandLogos, applyBrandColor, applyBrandKitToPage, ensureBrandLoaded, insertBrandLogo, insertBrandText, updateBrand, useBrand } from '../../state/brand';
import { mutate, useData } from '../../state/data';
import { useEditor } from '../../state/editor/store';
import { toastSuccess } from '../../state/toasts';
import { setAssetCategory } from '../../storage/assets';
import { AssetImage } from '../library/AssetImage';
import { closeOnPhone } from '../editor/panels/phone';
import { importFiles } from '../library/actions';

function FontRoleField({ role, value, disabled }: { role: FontRole; value: string; disabled: boolean }) {
  const id = useId();
  const assets = useData((state) => state.assets);
  const mine = assets.filter((asset) => isFontMime(asset.type));
  const name = t.redes.brand.roles[role];
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-1">
      <div className="min-w-0">
        <label htmlFor={id} className="field-label">
          {name}
        </label>
        <select
          id={id}
          className="panel-input"
          value={value}
          aria-label={t.redes.brand.fontFor(name)}
          style={{ fontFamily: `"${value}", "Inter Variable", sans-serif` }}
          onChange={(event) => {
            const family = event.target.value;
            void ensureFamily(family, async () => undefined);
            void updateBrand((kit) => ({ ...kit, fonts: { ...kit.fonts, [role]: family } }));
          }}
        >
          {mine.map((asset) => (
            <option key={asset.id} value={fontFamilyFor(asset.id)}>
              {asset.name}
            </option>
          ))}
          {FONT_CATALOG.map((font) => (
            <option key={font.family} value={font.family}>
              {font.label}
            </option>
          ))}
        </select>
      </div>
      <button type="button" className="panel-action" disabled={disabled} data-texto-marca={role} onClick={() => void insertBrandText(role).then((id) => id && closeOnPhone())}>
        <Plus size={14} aria-hidden />
        {t.redes.brand.addText(t.redes.brand.roleNames[role])}
      </button>
    </div>
  );
}

export default function BrandPanel() {
  const kit = useBrand((state) => state.kit);
  const status = useBrand((state) => state.status);
  const readOnly = useEditor((state) => state.readOnly);
  const doc = useEditor((state) => state.doc);
  const assets = useData((state) => state.assets);
  const [draft, setDraft] = useState<string>(DESIGN_DEFAULTS.violet);
  const fileRef = useRef<HTMLInputElement>(null);
  const colorId = useId();
  useEffect(() => ensureBrandLoaded(), []);
  useEffect(() => {
    for (const family of Object.values(kit.fonts)) void ensureFamily(family, async () => undefined);
  }, [kit.fonts]);
  const logos = kit.logos.map((id) => assets.find((asset) => asset.id === id)).filter((asset) => asset !== undefined && isImageMime(asset.type));

  if (status !== 'ready') return <p role="status" className="p-3 text-xs text-soft">{t.redes.brand.loading}</p>;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-3" data-kit-marca="">
      <p className="px-3 pt-2 text-xs text-soft">{t.redes.brand.lead}</p>
      <section className="px-3 py-2" aria-labelledby="marca-colores">
        <h3 id="marca-colores" className="panel-heading mb-1">
          {t.redes.brand.colors}
        </h3>
        {kit.colors.length === 0 ? (
          <p className="mb-2 text-xs text-muted">{t.redes.brand.noColors}</p>
        ) : (
          <>
            <p className="mb-2 text-xs text-muted">{t.redes.brand.colorHint}</p>
            <ul className="mb-2 flex flex-wrap gap-1.5" data-colores-marca="">
              {kit.colors.map((color) => (
                <li key={color} className="brand-color">
                  <button type="button" className="brand-swatch" style={{ background: color }} aria-label={t.redes.brand.applyColor(color)} title={color} disabled={readOnly} onClick={() => applyBrandColor(color)} />
                  <button type="button" className="brand-remove" aria-label={t.redes.brand.removeColor(color)} onClick={() => void updateBrand((current) => removeBrandColor(current, color))}>
                    <X size={11} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="flex flex-wrap items-end gap-1">
          <label htmlFor={colorId} className="sr-only">
            {t.redes.brand.newColor}
          </label>
          <input id={colorId} type="color" className="color-swatch" value={draft.slice(0, 7).toLowerCase()} onChange={(event) => setDraft(event.target.value)} data-color-nuevo="" />
          <button type="button" className="panel-action" onClick={() => void updateBrand((current) => addBrandColor(current, draft))} data-anadir-color="">
            <Plus size={14} aria-hidden />
            {t.redes.brand.addColor}
          </button>
          <button
            type="button"
            className="panel-action"
            disabled={!doc}
            data-colores-diseno=""
            onClick={() => void updateBrand((current) => (doc ? documentColors(doc, 8).reduce(addBrandColor, current) : current))}
          >
            {t.redes.brand.fromDocument}
          </button>
        </div>
      </section>
      <section className="border-t border-tint-strong px-3 py-2" aria-labelledby="marca-fuentes">
        <h3 id="marca-fuentes" className="panel-heading mb-2">
          {t.redes.brand.fonts}
        </h3>
        <div className="grid gap-2">
          {FONT_ROLES.map((role) => (
            <FontRoleField key={role} role={role} value={kit.fonts[role]} disabled={readOnly} />
          ))}
        </div>
      </section>
      <section className="border-t border-tint-strong px-3 py-2" aria-labelledby="marca-logos">
        <h3 id="marca-logos" className="panel-heading mb-1">
          {t.redes.brand.logos}
        </h3>
        {logos.length === 0 ? (
          <p className="mb-2 text-xs text-muted">{t.redes.brand.noLogos}</p>
        ) : (
          <ul className="mb-2 grid grid-cols-3 gap-1" data-logos-marca="">
            {logos.map((asset) =>
              asset ? (
                <li key={asset.id} className="relative">
                  <button type="button" className="element-tile checker" aria-label={t.redes.brand.insertLogo(asset.name)} disabled={readOnly} onClick={() => {
                      insertBrandLogo(asset);
                      closeOnPhone();
                    }}>
                    <AssetImage asset={asset} alt="" className="aspect-square w-full object-contain" />
                  </button>
                  <button type="button" className="brand-remove absolute top-0.5 right-0.5" aria-label={t.redes.brand.removeLogo(asset.name)} onClick={() => void updateBrand((current) => ({ ...current, logos: current.logos.filter((id) => id !== asset.id) }))}>
                    <X size={11} aria-hidden />
                  </button>
                </li>
              ) : null,
            )}
          </ul>
        )}
        <input
          ref={fileRef}
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          data-testid="subir-logo"
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = '';
            void (async () => {
              const imported = await importFiles(files);
              const images = imported.filter((asset) => isImageMime(asset.type));
              // Quedan en la biblioteca, en la categoría de logotipos.
              if (images.length > 0) await mutate(async () => Promise.all(images.map((asset) => setAssetCategory(asset.id, 'logo'))));
              const added = await addBrandLogos(images);
              if (added > 0) toastSuccess(t.redes.brand.logosAdded(added));
            })();
          }}
        />
        <button type="button" className="panel-action" onClick={() => fileRef.current?.click()}>
          <Upload size={14} aria-hidden />
          {t.redes.brand.uploadLogo}
        </button>
        <p className="mt-1 text-xs text-muted">{t.redes.brand.logoRights}</p>
      </section>
      <section className="border-t border-tint-strong px-3 py-3">
        <button type="button" className="panel-action w-full" disabled={readOnly} data-aplicar-kit="" onClick={() => void applyBrandKitToPage().then(closeOnPhone)}>
          <WandSparkles size={15} aria-hidden />
          {t.redes.brand.apply}
        </button>
        <p className="mt-1 text-xs text-muted">{t.redes.brand.applyHint}</p>
      </section>
    </div>
  );
}
