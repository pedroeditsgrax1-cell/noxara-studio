// El logo dentro de la interfaz (mejora, bloque 3): los mismos trazados que los archivos de
// public/marca, pero con los colores del tema activo. Nítido a cualquier tamaño y sin fondo.
import { useId, type CSSProperties } from 'react';
import {
  BAND,
  BAND_AXIS,
  LEFT_LEG,
  LEFT_LEG_AXIS,
  LEFT_SHADOW,
  LOCKUP_BOX,
  NAME_LETTERS,
  RIGHT_LEG,
  RIGHT_LEG_AXIS,
  RIGHT_SHADOW,
  STUDIO_LETTERS,
  STUDIO_RULES,
  STUDIO_STROKE,
  SYMBOL_BOX,
} from './logo';

const LIGHT: CSSProperties = { stopColor: 'var(--color-mark-a)' };
const MID: CSSProperties = { stopColor: 'var(--color-mark-b)' };
const DEEP: CSSProperties = { stopColor: 'var(--color-mark-deep)' };
const SHADE: CSSProperties = { stopColor: 'var(--color-mark-deep)', stopOpacity: 0.85 };
const CLEAR: CSSProperties = { stopColor: 'var(--color-mark-deep)', stopOpacity: 0 };

type Axis = { x1: number; y1: number; x2: number; y2: number };

function Gradient({ id, axis, stops }: { id: string; axis: Axis; stops: [number, CSSProperties][] }) {
  return (
    <linearGradient id={id} gradientUnits="userSpaceOnUse" {...axis}>
      {stops.map(([offset, style]) => (
        <stop key={offset} offset={offset} style={style} />
      ))}
    </linearGradient>
  );
}

/** Piezas del símbolo con sus degradados: patas, sombras de la cinta y cinta. */
function SymbolParts() {
  const id = useId().replace(/:/g, '');
  const url = (name: string) => `url(#${id}${name})`;
  return (
    <>
      <defs>
        <Gradient id={`${id}l`} axis={LEFT_LEG_AXIS} stops={[[0, DEEP], [0.55, MID], [1, LIGHT]]} />
        <Gradient id={`${id}r`} axis={RIGHT_LEG_AXIS} stops={[[0, LIGHT], [0.45, MID], [1, DEEP]]} />
        <Gradient id={`${id}b`} axis={BAND_AXIS} stops={[[0, LIGHT], [0.3, MID], [0.7, MID], [1, LIGHT]]} />
        <Gradient id={`${id}ls`} axis={LEFT_SHADOW} stops={[[0, SHADE], [1, CLEAR]]} />
        <Gradient id={`${id}rs`} axis={RIGHT_SHADOW} stops={[[0, SHADE], [1, CLEAR]]} />
      </defs>
      <path fill={url('l')} d={LEFT_LEG} />
      <path fill={url('ls')} d={LEFT_LEG} />
      <path fill={url('r')} d={RIGHT_LEG} />
      <path fill={url('rs')} d={RIGHT_LEG} />
      <path fill={url('b')} d={BAND} />
    </>
  );
}

const box = (b: { x: number; y: number; width: number; height: number }) => `${b.x} ${b.y} ${b.width} ${b.height}`;

/** Símbolo propio de la N plegada. Toma sus colores del tema activo. */
export function NoxaraMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox={box(SYMBOL_BOX)}
      width={size}
      height={Math.round((size * SYMBOL_BOX.height) / SYMBOL_BOX.width)}
      className={className}
      aria-hidden="true"
      focusable="false"
      data-logo="simbolo"
    >
      <SymbolParts />
    </svg>
  );
}

/**
 * Logo completo: símbolo, NOXARA y STUDIO con sus filetes. El nombre usa el color de texto
 * del tema y STUDIO el acento claro (`.logo-name`, `.logo-studio` en global.css).
 */
export function NoxaraLogo({ label, className }: { label: string; className?: string }) {
  return (
    <svg viewBox={box(LOCKUP_BOX)} className={className} role="img" aria-label={label} focusable="false" data-logo="completo">
      <SymbolParts />
      <g className="logo-name">
        {NAME_LETTERS.flatMap(({ letter, paths, evenOdd }, index) =>
          paths.map((d, part) => <path key={`${letter}${index}-${part}`} d={d} fillRule={evenOdd ? 'evenodd' : undefined} />),
        )}
      </g>
      <g className="logo-studio" fill="none" strokeWidth={STUDIO_STROKE}>
        {STUDIO_LETTERS.map(({ letter, d }) => (
          <path key={letter} d={d} />
        ))}
      </g>
      <g className="logo-rules">
        {STUDIO_RULES.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </svg>
  );
}
