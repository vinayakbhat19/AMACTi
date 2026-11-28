/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: '#232024',
        'bg-slate': '#4F5358',
        'bg-slate-dark': '#3B3F44',
        cream: '#EFE7D2',
        'cream-dark': '#E6DEC8',
        'cream-light': '#FAF6EC',
        brick: '#A95B4A',
        'brick-dark': '#8A4638',
        desk: '#D59A5E',
        'desk-dark': '#B97D44',
        teal: '#237B84',
        'teal-dark': '#195D64',
        navy: '#2F4368',
        cyan: '#47E6E8',
        amber: '#E6B83B',
        green: '#3B7D3E',
        red: '#C0392B',
        muted: '#5A5248',
        background: '#070B14',
        surface: '#0D1322',
        surface2: '#121A2D',
        surfaceHover: '#18223B',
        surfaceBorder: '#1E293B',
        borderSubtle: 'rgba(255, 255, 255, 0.08)',
        borderGlow: 'rgba(56, 189, 248, 0.25)',
        accentPrimary: '#38BDF8',
        accentSecondary: '#10B981',
        accentWarning: '#F59E0B',
        accentDanger: '#F43F5E',
        accentNovel: '#A855F7',
        accentGold: '#EAB308',
      },
      fontFamily: {
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
        display: ['"Space Grotesk"', 'sans-serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif']
      },
      boxShadow: {
        'glow-cyan': '0 0 20px -5px rgba(56, 189, 248, 0.3)',
        'glow-rose': '0 0 20px -5px rgba(244, 63, 94, 0.35)',
        'glow-amber': '0 0 20px -5px rgba(245, 158, 11, 0.3)',
        'glow-emerald': '0 0 20px -5px rgba(16, 185, 129, 0.3)',
        'glow-purple': '0 0 20px -5px rgba(168, 85, 247, 0.3)',
        'subtle': '0 4px 20px -2px rgba(0, 0, 0, 0.5)',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'fade-in': 'fadeIn 0.25s ease-out forwards',
        'slide-up': 'slideUp 0.3s ease-out forwards',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0', transform: 'scale(0.99)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        }
      }
    },
  },
  plugins: [],
}
