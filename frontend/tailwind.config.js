/** @type {import('tailwindcss').Config} */
const withOpacity = (cssVar) =>
  `color-mix(in oklab, var(${cssVar}) calc(<alpha-value> * 100%), transparent)`;

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: withOpacity('--color-paper'),
        'paper-2': withOpacity('--color-paper-2'),
        'paper-3': withOpacity('--color-paper-3'),
        ink: withOpacity('--color-ink'),
        'ink-2': withOpacity('--color-ink-2'),
        muted: withOpacity('--color-muted'),
        rule: withOpacity('--color-rule'),
        'rule-2': withOpacity('--color-rule-2'),
        scrim: withOpacity('--color-scrim'),
        accent: withOpacity('--color-accent'),
        'accent-ink': withOpacity('--color-accent-ink'),
        'accent-soft': withOpacity('--color-accent-soft'),
        cool: withOpacity('--color-cool'),
        'cool-ink': withOpacity('--color-cool-ink'),
        'cool-soft': withOpacity('--color-cool-soft'),
        ok: withOpacity('--color-ok'),
        'ok-ink': withOpacity('--color-ok-ink'),
        'ok-soft': withOpacity('--color-ok-soft'),
        bad: withOpacity('--color-bad'),
        'bad-ink': withOpacity('--color-bad-ink'),
        'bad-soft': withOpacity('--color-bad-soft'),
        focus: withOpacity('--color-focus'),
        'signature-canvas': withOpacity('--color-signature-canvas'),
        'signature-ink': withOpacity('--color-signature-ink'),
        'signature-muted': withOpacity('--color-signature-muted'),
        'signature-rule': withOpacity('--color-signature-rule'),
      },
      zIndex: {
        base: 'var(--z-base)',
        raised: 'var(--z-raised)',
        dropdown: 'var(--z-dropdown)',
        sticky: 'var(--z-sticky)',
        'sticky-nav': 'var(--z-sticky-nav)',
        modal: 'var(--z-modal)',
        toast: 'var(--z-toast)',
        tooltip: 'var(--z-tooltip)',
      },
      fontFamily: {
        sans: ['var(--font-body)'],
        display: ['var(--font-display)'],
        mono: ['var(--font-outlier)'],
      },
      borderRadius: {
        card: 'var(--radius-card)',
        pill: 'var(--radius-pill)',
      },
      transitionDuration: {
        micro: 'var(--dur-micro)',
        short: 'var(--dur-short)',
        long: 'var(--dur-long)',
      },
      transitionTimingFunction: {
        out: 'var(--ease-out)',
        in: 'var(--ease-in)',
        'in-out': 'var(--ease-in-out)',
      },
    },
  },
  plugins: [],
};
