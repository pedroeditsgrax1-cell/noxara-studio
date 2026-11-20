import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { cn } from './cn';

type Variant = 'primary' | 'outline' | 'ghost' | 'danger' | 'invert';

const BASE =
  'inline-flex items-center justify-center gap-2 text-sm font-medium whitespace-nowrap transition-colors duration-150 ' +
  'disabled:cursor-not-allowed';

// Desactivado: el texto sigue legible en `disabled`; el relleno o el trazo avisan del estado.
const VARIANTS: Record<Variant, string> = {
  primary: 'fold bg-accent text-on-accent hover:bg-accent-hover hover:text-on-accent-hover disabled:bg-surface disabled:text-disabled min-h-10 px-5',
  outline: 'border border-control text-content hover:border-highlight disabled:border-dashed disabled:border-control disabled:text-disabled min-h-10 px-4',
  ghost: 'text-muted hover:text-content disabled:text-disabled min-h-10 px-3',
  danger: 'fold bg-invert text-on-invert hover:bg-invert-hover disabled:bg-surface disabled:text-disabled min-h-10 px-5',
  // Para usar sobre las barras y las superficies teñidas.
  invert: 'fold bg-invert text-invert-accent hover:bg-invert-hover hover:text-on-invert disabled:bg-surface disabled:text-disabled min-h-10 px-5',
};

function classes(variant: Variant, extra?: string): string {
  return cn(BASE, VARIANTS[variant], extra);
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

export function Button({ variant = 'outline', className, type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={classes(variant, className)} {...props} />;
}

export function ButtonLink({ variant = 'outline', className, ...props }: LinkProps & { variant?: Variant }) {
  return <Link className={classes(variant, className)} {...props} />;
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  children: ReactNode;
}

export function IconButton({ label, className, type = 'button', children, ...props }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex size-9 items-center justify-center text-muted transition-colors duration-150 hover:text-content',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
