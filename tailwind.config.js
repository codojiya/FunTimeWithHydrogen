/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans"',
          '"Noto Sans Devanagari"',
          '"Segoe UI Variable"',
          '"Segoe UI"',
          'sans-serif',
        ],
        hand: ['"Caveat"', 'cursive'],
      },
      colors: {
        canvas: 'var(--canvas)',
        main: 'var(--canvas)',
        sidebar: 'var(--sidebar)',
        surface: 'var(--surface)',
        card: 'var(--surface)',
        elevated: 'var(--elevated)',
        hover: 'var(--hover)',
        selected: 'var(--selected)',
        border: 'var(--border)',
        'border-strong': 'var(--border-strong)',
        primary: 'var(--text-primary)',
        secondary: 'var(--text-secondary)',
        muted: 'var(--text-muted)',
        accent: {
          DEFAULT: 'var(--accent)',
          hover: 'var(--accent-hover)',
          subtle: 'var(--accent-subtle)',
          soft: 'var(--accent-subtle)',
        },
        'on-accent': 'var(--on-accent)',
        success: 'var(--success)',
        warning: 'var(--warning)',
        danger: 'var(--danger)',
        youtube: 'var(--youtube)',
        instagram: 'var(--instagram)',
      },
      transitionTimingFunction: {
        native: 'cubic-bezier(0.2, 0, 0, 1)',
      },
    },
  },
  plugins: [],
};
