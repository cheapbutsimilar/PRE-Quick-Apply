import type { Config } from 'tailwindcss';

/**
 * Monochrome NLE palette (Premiere / After Effects-like): neutral graphite
 * surfaces, 1px hairlines, muted icons and a single selection/focus blue.
 *
 * Tailwind v3 is used on purpose: CEP 11/12 ships Chromium 88/99, which does
 * not support the modern CSS (oklch, @property, color-mix) Tailwind v4 emits.
 */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Adobe Clean"', '"Segoe UI"', '-apple-system', 'BlinkMacSystemFont', '"SF Pro Text"', 'Pretendard', '"Apple SD Gothic Neo"', '"Malgun Gothic"', 'system-ui', 'sans-serif'],
        mono: ['"SF Mono"', 'Menlo', 'Consolas', '"Roboto Mono"', 'monospace'],
      },
      colors: {
        ui: {
          bg: '#141414',
          panel: '#1A1A1A',
          raised: '#1E1E1E',
          field: '#171717',
          hover: '#262626',
          line: '#2D2D2D',
          line2: '#3A3A3A',
          text: '#E1E1E1',
          dim: '#BDBDBD',
          muted: '#8E8E93',
          faint: '#5F5F63',
          accent: '#2680EB',
          'accent-hover': '#378EF0',
          danger: '#E34850',
        },
      },
      borderRadius: {
        sm: '2px',
        DEFAULT: '3px',
        md: '4px',
      },
    },
  },
  plugins: [],
} satisfies Config;
