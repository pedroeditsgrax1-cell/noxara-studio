import { Expand, ImageUpscale, MoreHorizontal, Scissors, Star, WandSparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { paths } from '../../app/paths';
import { isMediaMime } from '../../core/assets/types';
import { t } from '../../i18n/es-MX';
import type { AssetRecord } from '../../storage/types';
import { IconButton } from '../../ui/Button';
import { cn } from '../../ui/cn';
import { formatBytes } from '../../ui/format';
import { Menu } from '../../ui/Menu';
import { designFromAsset, isFontAsset, toggleAssetFavorite } from './actions';
import { AssetImage } from './AssetImage';
import { assetMenu } from './assetMenu';

export function AssetTile({ asset }: { asset: AssetRecord }) {
  const navigate = useNavigate();
  const favoriteLabel = asset.favorite ? t.library.unfavorite : t.library.favorite;

  return (
    <div className="tile relative min-w-0">
      <div className="checker flex aspect-square items-center justify-center overflow-hidden border border-line">
        <AssetImage asset={asset} alt={t.library.imageAlt(asset.name)} className="size-full object-contain" />
      </div>
      <p className="mt-2 truncate text-sm font-medium">{asset.name}</p>
      <p className="truncate text-xs text-muted">
        {t.library.categories[asset.category]} · {formatBytes(asset.size)}
      </p>
      <div className="absolute top-1 right-1 flex">
        <IconButton
          label={favoriteLabel}
          aria-pressed={asset.favorite}
          className={cn('size-8! bg-accent text-on-accent!', !asset.favorite && 'tile-actions')}
          data-idle="true"
          onClick={() => void toggleAssetFavorite(asset)}
        >
          <Star size={15} aria-hidden fill={asset.favorite ? 'currentColor' : 'none'} />
        </IconButton>
        <Menu
          label={t.common.moreActions(asset.name)}
          trigger={<MoreHorizontal size={16} aria-hidden />}
          triggerClassName="size-8 bg-accent text-on-accent hover:bg-accent-hover hover:text-on-accent-hover"
          items={[
            ...(isFontAsset(asset) || isMediaMime(asset.type)
              ? []
              : [
                  {
                    label: t.library.useInDesign,
                    icon: <WandSparkles size={15} />,
                    onSelect: () => void designFromAsset(asset, navigate),
                  },
                  // Los SVG ya son nítidos a cualquier tamaño: no se ofrecen para ampliar.
                  ...(asset.type === 'image/svg+xml'
                    ? []
                    : [
                        { label: t.upscale.title, icon: <ImageUpscale size={15} />, onSelect: () => navigate(paths.upscaleAsset(asset.id)) },
                        { label: t.matte.title, icon: <Scissors size={15} />, onSelect: () => navigate(paths.backgroundAsset(asset.id)) },
                        { label: t.expand.title, icon: <Expand size={15} />, onSelect: () => navigate(paths.expandAsset(asset.id)) },
                      ]),
                ]),
            ...assetMenu(asset),
          ]}
        />
      </div>
    </div>
  );
}
