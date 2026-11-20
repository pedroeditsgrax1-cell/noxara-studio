// Miniaturas reales dentro de los clips (mejora, bloque 5): fotogramas del video a lo largo del clip
// y onda del audio. Se piden en segundo plano y llegan cuando están; mientras, el clip se ve como
// siempre. Son decorativas: el nombre y los datos del clip siguen en su botón.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { assetIdFromRef, type AudioClip, type VideoObject } from '../../core/document/model';
import { mediaAtLocal, speedOf } from '../../core/video/clip-media';
import { peaksWindow, type AudioPeaks } from '../../core/video/peaks';
import { audioPeaks, videoFrame } from '../../media/thumbnails';

const MAX_TILES = 40;
const MAX_FRAME_HEIGHT = 96;

function useSize(ref: RefObject<HTMLElement | null>): { width: number; height: number } {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setSize((current) => (current.width === element.clientWidth && current.height === element.clientHeight ? current : { width: element.clientWidth, height: element.clientHeight }));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

/** Fotogramas del clip de video, uno por cada hueco del ancho de un fotograma. */
export function VideoFrames({ video, length, aspect }: { video: VideoObject; length: number; aspect: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const { width, height } = useSize(ref);
  const assetId = assetIdFromRef(video.src);
  const tileWidth = Math.max(12, height * (aspect > 0 ? aspect : 16 / 9));
  const count = width > 0 && height > 0 ? Math.min(MAX_TILES, Math.max(1, Math.ceil(width / tileWidth))) : 0;
  const pixelHeight = Math.min(MAX_FRAME_HEIGHT, Math.round(height * (window.devicePixelRatio || 1)));
  const times = useMemo(
    () => Array.from({ length: count }, (_, index) => mediaAtLocal(video, ((index + 0.5) * Math.max(1, length)) / count)),
    [count, length, video],
  );
  const [urls, setUrls] = useState<(string | null)[]>([]);
  useEffect(() => {
    if (!assetId || count === 0 || pixelHeight <= 0) return;
    let alive = true;
    const next: (string | null)[] = new Array<string | null>(times.length).fill(null);
    times.forEach((time, index) => {
      void videoFrame(assetId, time, pixelHeight).then((url) => {
        if (!alive) return;
        next[index] = url;
        setUrls([...next]);
      });
    });
    return () => {
      alive = false;
    };
  }, [assetId, times, pixelHeight, count]);
  // Con muchos huecos (clip largo o mucho zoom) se piden como mucho MAX_TILES y se reparten el ancho.
  const shown = count > 0 ? Math.max(tileWidth, width / count) : tileWidth;
  return (
    <span ref={ref} className="clip-frames" aria-hidden data-fotogramas={urls.filter(Boolean).length}>
      {urls.map((url, index) => (url ? <img key={index} src={url} alt="" draggable={false} style={{ width: shown }} /> : <span key={index} className="clip-frame-empty" style={{ width: shown }} />))}
    </span>
  );
}

/** Onda del tramo del audio que se ve en el clip. */
export function AudioWave({ clip, localFrom, localTo }: { clip: AudioClip; localFrom: number; localTo: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const { width } = useSize(ref);
  const assetId = assetIdFromRef(clip.src);
  const [peaks, setPeaks] = useState<AudioPeaks | null>(null);
  useEffect(() => {
    if (!assetId) return;
    let alive = true;
    void audioPeaks(assetId).then((value) => alive && setPeaks(value));
    return () => {
      alive = false;
    };
  }, [assetId]);
  const columns = Math.max(1, Math.min(800, Math.floor(width / 2)));
  const speed = speedOf(clip);
  // Milisegundos del archivo: el clip suena desde `trimStart` a su velocidad (al revés, desde el final).
  const span = clip.length * speed;
  const from = clip.reverse ? clip.trimStart + span - localTo * speed : clip.trimStart + localFrom * speed;
  const to = clip.reverse ? clip.trimStart + span - localFrom * speed : clip.trimStart + localTo * speed;
  const values = useMemo(() => (peaks ? peaksWindow(peaks, from, to, columns, clip.reverse === true) : null), [peaks, from, to, columns, clip.reverse]);
  const path = useMemo(() => {
    if (!values) return '';
    return values.map((value, index) => {
      const h = Math.max(1.5, value * 92);
      return `M${index} ${(50 - h / 2).toFixed(1)}h0.7v${h.toFixed(1)}h-0.7Z`;
    }).join('');
  }, [values]);
  return (
    <span ref={ref} className="clip-wave" aria-hidden data-onda={values ? values.length : 0}>
      {values && (
        <svg viewBox={`0 0 ${values.length} 100`} preserveAspectRatio="none" className="size-full">
          <path d={path} fill="currentColor" />
        </svg>
      )}
    </span>
  );
}
