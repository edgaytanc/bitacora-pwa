# Design: TRAZIX — Servicio en Sitio y Taller Interno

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
  --color-rule: oklch(86% 0.010 250);  --color-rule-2: oklch(62% 0.012 250);  --color-scrim: oklch(14% 0.010 250);
  --color-accent: oklch(52% 0.14 70);  --color-accent-ink: oklch(98% 0.005 80);  --color-focus: oklch(52% 0.14 70);
  --color-cool: oklch(48% 0.14 250);  --color-cool-ink: oklch(98% 0.005 250);
  --color-ok: oklch(45% 0.13 150);  --color-ok-ink: oklch(98% 0.005 150);
  --color-bad: oklch(49% 0.16 25);  --color-bad-ink: oklch(98% 0.005 25);
  --color-signature-canvas: oklch(97.2% 0.006 85);  --color-signature-ink: oklch(19% 0.010 250);
  --color-signature-muted: oklch(42% 0.012 250);  --color-signature-rule: oklch(68% 0.012 250);
  --font-display: "Host Grotesk", ui-sans-serif, system-ui, sans-serif;
  --font-body: var(--font-display);
  --font-outlier: "Atkinson Hyperlegible Mono", ui-monospace, monospace;
  --radius-card: 10px;  --radius-pill: 6px;  --rule-hair: 1px;  --shadow-card: none;
}
```
Dark mode (`.dark`) maps directly to Console's native `graphite` ladder (`oklch(17% 0.008 250)` ground, `oklch(21% 0.009 250)` panels, `oklch(13.5% 0.007 250)` recessed wells, `--color-rule-2` `oklch(52% 0.012 250)` for ≥ 3.0:1 WCAG 1.4.11 control contrast, `--color-scrim` `oklch(6% 0.008 250)` so modal/drawer/lightbox backdrops always darken cleanly without white glare, amber `oklch(82% 0.15 80)` for people and primary actions, cool blue `oklch(77% 0.12 245)` for instrument readings and sync telemetry). The signature canvas (`--color-signature-*`) stays invariant light with dark ink/muted/rule tokens across both modes so PNG exports and dark-mode contrast remain ≥ 4.5:1.

## Controls
- Primary: solid `--color-accent` fill with `--color-accent-ink`, 6px radius (`--radius-pill`), `40px` desktop min-height, `44px` mobile (`< 640px`) min-height (`48px` for primary field-capture CTAs).
- Secondary: 1px `--color-rule-2` outline on `--color-paper-2`, same radius and responsive touch height (`40px` desktop / `44px` mobile).
- Inputs: `--color-paper-3` fill with 1px `--color-rule-2` border, 6px radius, `scroll-margin-bottom: 96px`, `16px` (`1rem`) font-size and `44px` min-height on mobile (`< 640px`) to prevent iOS Safari auto-zoom, instant `:focus-visible` outline.
- Surfaces: hairline panels (`1px solid var(--color-rule)` on `--color-paper-2`, 10px radius, zero drop shadow).
- Layering: semantic z-index tokens (`--z-dropdown`, `--z-sticky`, `--z-sticky-nav`, `--z-modal`, `--z-toast`, `--z-tooltip`) mapped in Tailwind; overlays use `bg-scrim/50` (modals/drawers) and `bg-scrim/80` (photo lightboxes).

## Motion
- Character: calm, state-only (`--dur-micro` 120ms, `--dur-short` 220ms); zero entrance reveals, zero hover zoom on images; `prefers-reduced-motion: reduce` collapses all transitions immediately.

## Exports
`frontend/src/tokens.css` mapped into `frontend/tailwind.config.js` via `color-mix(in oklab, var(--color-*) calc(<alpha-value> * 100%), transparent)` for full opacity-modifier support (`paper`, `paper-2`, `paper-3`, `ink`, `ink-2`, `muted`, `rule`, `rule-2`, `scrim`, `accent`, `accent-ink`, `cool`, `cool-ink`, `ok`, `ok-ink`, `bad`, `bad-ink`, `signature-*`) plus semantic `zIndex` tokens.
