// Grupo de temas: radios nativos, así las flechas y el lector de pantalla funcionan solos.
import { Check } from 'lucide-react';
import { useId, type CSSProperties } from 'react';
import { t } from '../../i18n/es-MX';
import { chooseTheme, useSettings } from '../../state/settings';
import { toastError } from '../../state/toasts';
import { THEMES, type Theme, type ThemeId } from '../../theme/themes';

/** Interfaz en miniatura con los colores reales del tema, sea cual sea el activo. */
function ThemeSwatch({ theme }: { theme: Theme }) {
  const c = theme.tokens;
  const paint = (background: string): CSSProperties => ({ background });
  return (
    <span aria-hidden className="theme-swatch" style={{ background: c.ground, borderColor: c.line }}>
      <span className="theme-swatch-rail" style={paint(`linear-gradient(180deg, ${c.railFrom}, ${c.railTo})`)} />
      <span className="theme-swatch-body">
        <span className="theme-swatch-text" style={paint(c.content)} />
        <span className="theme-swatch-text theme-swatch-text-short" style={paint(c.muted)} />
        <span className="theme-swatch-button" style={paint(c.accent)}>
          <span className="theme-swatch-label" style={paint(c.onAccent)} />
        </span>
      </span>
    </span>
  );
}

function pick(id: ThemeId): void {
  chooseTheme(id).catch(toastError);
}

export function ThemeOptions() {
  const current = useSettings((state) => state.theme);
  const name = useId();
  return (
    <div role="radiogroup" aria-label={t.theme.title} className="theme-grid">
      {THEMES.map((theme) => {
        const selected = theme.id === current;
        return (
          <label key={theme.id} className="theme-option" data-tema={theme.id}>
            <input
              type="radio"
              name={name}
              value={theme.id}
              checked={selected}
              className="sr-only"
              onChange={() => pick(theme.id)}
            />
            <ThemeSwatch theme={theme} />
            <span className="font-medium">{theme.name}</span>
            <span className="theme-option-kind">{theme.kind === 'dark' ? t.theme.dark : t.theme.light}</span>
            {selected && (
              <span className="theme-option-check">
                <Check size={12} strokeWidth={3} aria-hidden />
              </span>
            )}
          </label>
        );
      })}
    </div>
  );
}
