/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      screens: {
        // The permanent-sidebar-vs-mobile-drawer split used to be plain
        // `md:` (768px width only) — but plenty of phones exceed 768px of
        // CSS width in landscape (commonly ~740-930px) while still only
        // having ~400px of height, so they got the "desktop" chrome: a
        // permanent 240px sidebar with no hamburger, squeezed into a short
        // screen. `dock` requires real height too, so only a genuine
        // tablet/laptop gets the docked sidebar; a landscape phone still
        // gets the mobile drawer. Used wherever the sidebar's docked state
        // is decided — keep every one of those spots on `dock:`, not `md:`.
        dock: { raw: '(min-width: 768px) and (min-height: 500px)' },
        // A phone on its side: under 500px of height, where every pinned
        // row (a sheet's title, its Save row) costs a field.
        short: { raw: '(max-height: 499px)' },
      },
      fontFamily: {
        // Set in globals.css, so a printed sheet can keep its own (.paper-type).
        display: ['var(--font-ui)'],
        body:    ['var(--font-ui)'],
        mono:    ['var(--font-num)'],
      },
      fontSize: {
        xs: ['var(--fs-xs)', { lineHeight: 'var(--lh-xs)' }],
        sm: ['var(--fs-sm)', { lineHeight: 'var(--lh-sm)' }],
      },
      colors: {
        navy: {
          50:  '#f0f2f8',
          100: '#dde2f0',
          200: '#bcc7e3',
          300: '#92a3d0',
          400: '#6b80bc',
          500: '#4f65ab',
          600: '#3e4f8f',
          700: '#2d3a6b' ,
          800: '#1e2748',
          900: '#131a32',
          950: '#0a0f1e',
        },
        gold: {
          50:  '#fffbeb',
          100: '#fef3c7',
          300: '#fcd34d',
          400: '#fbbf24',
          500: '#f59e0b',
          600: '#d97706',
          700: '#b45309',
          800: '#92400e',
        },
        slate: {
          50:  '#f8fafc',
          100: '#f1f5f9',
          200: '#e2e8f0',
          300: '#cbd5e1',
          400: '#94a3b8',
          500: '#64748b',
          600: '#475569',
          700: '#334155',
          800: '#1e293b',
          900: '#0f172a',
        },
      },
      boxShadow: {
        card:       '0 1px 2px rgba(10,15,30,0.04)',
        'card-hover': '0 2px 8px rgba(10,15,30,0.12), 0 8px 32px rgba(10,15,30,0.08)',
        // A panel that stands on the page by its shadow, with no outline.
        soft:       '0 1px 2px rgba(19,26,50,0.05), 0 10px 24px -10px rgba(19,26,50,0.16)',
        sidebar:    '4px 0 24px rgba(10,15,30,0.15)',
      },
    },
  },
  plugins: [
    // `can-hover:opacity-0` hides a row's secondary buttons until hover only
    // where hovering is possible; a phone or touch tablet always shows them.
    ({ addVariant }) => addVariant('can-hover', '@media (hover: hover)'),
  ],
}
