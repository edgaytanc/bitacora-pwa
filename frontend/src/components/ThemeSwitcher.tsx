import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme, type ThemePreference } from '../context/ThemeContext';

interface ThemeSwitcherProps {
  variant?: 'segmented' | 'compact';
}

const OPTIONS: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Claro', icon: Sun },
  { value: 'dark', label: 'Oscuro', icon: Moon },
  { value: 'system', label: 'Sistema', icon: Monitor },
];

export function ThemeSwitcher({ variant = 'segmented' }: ThemeSwitcherProps) {
  const { theme, setTheme, cycleTheme } = useTheme();

  if (variant === 'compact') {
    const activeOption = OPTIONS.find((o) => o.value === theme) ?? OPTIONS[2];
    const ActiveIcon = activeOption.icon;
    return (
      <button
        type="button"
        onClick={cycleTheme}
        title={`Tema: ${activeOption.label} (clic para cambiar)`}
        aria-label={`Cambiar tema visual. Actual: ${activeOption.label}`}
        className="inline-flex h-11 w-11 items-center justify-center rounded-pill border border-rule-2 bg-paper-2 text-ink-2 transition-colors duration-micro hover:bg-paper-3 hover:text-ink lg:h-9 lg:w-9"
      >
        <ActiveIcon className="h-4 w-4" />
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label="Selector de tema visual"
      className="inline-flex h-11 items-center rounded-pill border border-rule bg-paper-3 p-0.5 lg:h-9"
    >
      {OPTIONS.map((option) => {
        const Icon = option.icon;
        const active = theme === option.value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => setTheme(option.value)}
            aria-pressed={active}
            title={`Tema ${option.label}`}
            className={`inline-flex h-full items-center gap-1.5 whitespace-nowrap rounded px-2.5 text-xs font-medium transition-colors duration-micro ${
              active
                ? 'bg-paper-2 text-ink ring-1 ring-rule-2'
                : 'text-muted hover:text-ink'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
