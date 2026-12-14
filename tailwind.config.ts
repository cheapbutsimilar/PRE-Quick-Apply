import type { Config } from 'tailwindcss';

/**
 * Tailwind v3 is used on purpose: CEP 11/12 ships Chromium 88/99, which does
 * not support the modern CSS (oklch, @property, color-mix) Tailwind v4 emits.
 */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'SF Pro Text', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'SF Mono', 'Menlo', 'Consolas', 'monospace'],
      },
      colors: {
        ink: {
          950: '#07080b',
          900: '#0c0e13',
          850: '#11141a',
          800: '#161a22',
          700: '#1f2430',
          600: '#2a3040',
          500: '#3a4256',
          400: '#5b6479',
          300: '#8891a6',
          200: '#b6bdcc',
          100: '#dde1ea',
        },
        accent: {
          DEFAULT: '#7c8cff',
          soft: '#a5b0ff',
          deep: '#5562e8',
        },
        mint: '#4ade9b',
        amber: '#fbbf5a',
        rose: '#fb7185',
      },
      boxShadow: {
        glass: '0 1px 0 0 rgba(255,255,255,0.06) inset, 0 0 0 1px rgba(255,255,255,0.06), 0 12px 40px -12px rgba(0,0,0,0.65)',
        glow: '0 0 0 1px rgba(124,140,255,0.45), 0 8px 30px -8px rgba(124,140,255,0.55)',
        key: '0 1px 0 0 rgba(255,255,255,0.08) inset, 0 1px 0 0 rgba(0,0,0,0.4)',
      },
      backdropBlur: {
        xs: '2px',
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
      animation: {
        shimmer: 'shimmer 2.4s linear infinite',
      },
    },
  },
  plugins: [],
} satisfies Config;
