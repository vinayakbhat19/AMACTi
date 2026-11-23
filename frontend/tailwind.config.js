/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        background: '#0B0F1A',
        surface: '#131929',
        surfaceHover: '#1B2340',
        borderSubtle: '#2A3558',
        accentPrimary: '#4A8FFF',
        accentSecondary: '#38C98E',
        accentWarning: '#F5A623',
        accentDanger: '#E05C6A',
        accentNovel: '#F472B6'
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'monospace'],
        display: ['Space Grotesk', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif']
      }
    },
  },
  plugins: [],
}
