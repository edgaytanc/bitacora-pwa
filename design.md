# Design: Bitácora de Servicio PWA

The locked system. Every Hallmark run reads this first and screens share it. Change it on purpose; the file is the rule.

## System
- Genre: modern-minimal
- Shape of the first page: app screen
- Theme: Console (dealt 2/3, dual mode: graphite dark + paper light)
- Axes: dark/grotesk-sans/chromatic-amber · posture: restrained

## Tokens
`frontend/src/tokens.css` is the source of truth. The roles:
```css
:root {
  --color-paper: oklch(97.2% 0.006 85);  --color-paper-2: oklch(99.1% 0.003 85);  --color-paper-3: oklch(94.2% 0.007 250);
  --color-ink: oklch(19% 0.010 250);  --color-ink-2: oklch(34% 0.010 250);  --color-muted: oklch(46% 0.012 250);
  --color-rule: oklch(86% 0.010 250);  --color-rule-2: oklch(72% 0.012 250);
  --color-accent: oklch(52% 0.14 70);  --color-accent-ink: oklch(98% 0.005 80);  --color-focus: oklch(52% 0.14 70);
  --color-cool: oklch(48% 0.14 250);  --color-ok: oklch(45% 0.13 150);  --color-bad: oklch(49% 0.16 25);
  --font-display: "Host Grotesk", ui-sans-serif, system-ui, sans-serif;
  --font-body: var(--font-display);
  --font-outlier: "Atkinson Hyperlegible Mono", ui-monospace, monospace;
  --radius-card: 10px;  --radius-pill: 6px;  --rule-hair: 1px;  --shadow-card: none;
}
```
Dark mode (`.dark`) maps directly to Console's native `graphite` ladder (`oklch(17% 0.008 250)` ground, `oklch(21% 0.009 250)` panels, `oklch(13.5% 0.007 250)` recessed wells, amber `oklch(82% 0.15 80)` for people and primary actions, cool blue `oklch(77% 0.12 245)` for instrument readings and sync telemetry).

## Controls
- Primary: solid `--color-accent` fill with `--color-accent-ink`, 6px radius (`--radius-pill`), 40px min-height.
- Secondary: 1px `--color-rule-2` outline on `--color-paper-2`, same radius and height.
- Inputs: `--color-paper-3` fill with 1px `--color-rule-2` border, 6px radius, instant `:focus-visible` outline.
- Surfaces: hairline panels (`1px solid var(--color-rule)` on `--color-paper-2`, 10px radius, zero drop shadow).

## Motion
- Character: calm, state-only (`--dur-micro` 120ms, `--dur-short` 220ms); zero entrance reveals, zero hover zoom on images; `prefers-reduced-motion: reduce` collapses all transitions immediately.

## Exports
`frontend/src/tokens.css` mapped into `frontend/tailwind.config.js` semantic utility names (`paper`, `paper-2`, `paper-3`, `ink`, `ink-2`, `muted`, `rule`, `rule-2`, `accent`, `cool`, `ok`, `bad`).
