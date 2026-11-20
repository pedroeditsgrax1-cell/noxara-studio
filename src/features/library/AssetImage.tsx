import { Film, Music } from 'lucide-react';
import { useEffect, useState } from 'react';
import { isAudioMime, isFontMime, isVideoMime } from '../../core/assets/types';
import { formatTime } from '../../core/animation/timeline';
import { peaksWindow } from '../../core/video/peaks';
import { audioPeaks, videoFrame } from '../../media/thumbnails';
import type { AssetRecord } from '../../storage/types';
import { cn } from '../../ui/cn';
import { useObjectUrl } from '../../ui/hooks';
import { FontSample } from './FontSample';

interface AssetImageProps {
  asset: AssetRecord;
  alt: string;
  className?: string;
}

/**
 * Muestra un recurso, SVG incluidos, siempre con <img> y URL de objeto:
 * así un SVG nunca entra en el DOM ni ejecuta nada. La URL se libera sola.
 */
export function AssetImage({ asset, alt, className }: AssetImageProps) {
  if (isFontMime(asset.type)) return <FontSample asset={asset} className={className} />;
  if (isVideoMime(asset.type) || isAudioMime(asset.type)) return <MediaSample asset={asset} alt={alt} className={className} />;
  return <BitmapImage asset={asset} alt={alt} className={className} />;
}

/**
 * Vídeo o audio: su icono y su duración. Mejora, bloque 5: un video muestra un fotograma real y, al
 * pasar el puntero (o el dedo) por encima, otros fotogramas a lo largo del archivo; un audio, su onda.
 * Se calculan en segundo plano y se guardan en memoria.
 */
function MediaSample({ asset, alt, className }: AssetImageProps) {
  const video = isVideoMime(asset.type);
  const Icon = video ? Film : Music;
  return (
    <span role="img" aria-label={alt} className={cn('media-sample relative', className)} data-media={video ? 'video' : 'audio'}>
      {video ? <VideoPoster asset={asset} /> : <AudioPoster asset={asset} />}
      <span className="media-sample-badge">
        <Icon size={14} aria-hidden />
        {asset.duration ? <span className="text-xs tabular-nums">{formatTime(asset.duration)}</span> : null}
      </span>
    </span>
  );
}

/** Momentos del video que se muestran al recorrerlo con el puntero. */
const SCRUB_STEPS = 8;
const POSTER_HEIGHT = 240;

function VideoPoster({ asset }: { asset: AssetRecord }) {
  const duration = asset.duration ?? 0;
  const [step, setStep] = useState<number | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  // Fotograma de portada: el 10 % (el primero suele ser negro).
  const time = step === null ? duration * 0.1 : (duration * (step + 0.5)) / SCRUB_STEPS;
  useEffect(() => {
    let alive = true;
    void videoFrame(asset.id, time, POSTER_HEIGHT).then((next) => {
      if (alive && next) setUrl(next);
    });
    return () => {
      alive = false;
    };
  }, [asset.id, time]);
  return (
    <span
      className="media-poster"
      data-portada-video={url ? 'lista' : 'cargando'}
      onPointerMove={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        setStep(Math.min(SCRUB_STEPS - 1, Math.max(0, Math.floor(((event.clientX - box.left) / Math.max(1, box.width)) * SCRUB_STEPS))));
      }}
      onPointerLeave={() => setStep(null)}
    >
      {url && <img src={url} alt="" draggable={false} className="size-full object-contain" />}
      {step !== null && <span className="media-scrub" style={{ width: `${((step + 1) / SCRUB_STEPS) * 100}%` }} />}
    </span>
  );
}

function AudioPoster({ asset }: { asset: AssetRecord }) {
  const [values, setValues] = useState<number[] | null>(null);
  useEffect(() => {
    let alive = true;
    void audioPeaks(asset.id).then((peaks) => {
      if (alive && peaks) setValues(peaksWindow(peaks, 0, peaks.duration, 64));
    });
    return () => {
      alive = false;
    };
  }, [asset.id]);
  if (!values) return null;
  return (
    <svg viewBox={`0 0 ${values.length} 100`} preserveAspectRatio="none" className="media-wave" aria-hidden data-onda-biblioteca={values.length}>
      <path d={values.map((value, index) => `M${index + 0.15} ${(50 - Math.max(2, value * 90) / 2).toFixed(1)}h0.7v${Math.max(2, value * 90).toFixed(1)}h-0.7Z`).join('')} fill="currentColor" />
    </svg>
  );
}

function BitmapImage({ asset, alt, className }: AssetImageProps) {
  // Cada lectura de IndexedDB da un Blob distinto con los mismos bytes: se conserva el primero.
  const [blob] = useState(asset.blob);
  const url = useObjectUrl(blob);
  if (!url) return <span className={cn('block', className)} />;
  return <img src={url} alt={alt} loading="lazy" decoding="async" draggable={false} className={className} />;
}
