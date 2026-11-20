// Muestra de una fuente importada, escrita con ella misma.
import { useEffect, useState } from 'react';
import { fontFamilyFor } from '../../core/document/model';
import { ensureAssetFont } from '../../fonts/registry';
import { t } from '../../i18n/es-MX';
import { getAsset } from '../../storage/assets';
import type { AssetRecord } from '../../storage/types';
import { cn } from '../../ui/cn';

export function FontSample({ asset, className }: { asset: AssetRecord; className?: string }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let current = true;
    void ensureAssetFont(asset.id, async (id) => (await getAsset(id))?.blob).then((loaded) => {
      if (current) setReady(loaded);
    });
    return () => {
      current = false;
    };
  }, [asset.id]);
  return (
    <span
      aria-label={t.library.fontSample(asset.name)}
      role="img"
      style={ready ? { fontFamily: `"${fontFamilyFor(asset.id)}"` } : undefined}
      className={cn('flex items-center justify-center text-4xl text-content', className)}
    >
      Aa
    </span>
  );
}
