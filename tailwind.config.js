/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./src/renderer/src/**/*.{js,ts,jsx,tsx}', './src/renderer/index.html'],
  theme: {
    extend: {
      fontFamily: {
        mono: ['JetBrains Mono', 'monospace'],
      },
      colors: {
        amber: {
          500: '#EF9F27',
          700: '#BA7517',
        },
        teal: {
          600: '#1D9E75',
        },
        blue: {
          500: '#378ADD',
        },
        purple: {
          400: '#7F77DD',
        },
        zinc: {
          100: '#E8E8EC',
          400: '#AAAAB8',
          600: '#555560',
          800: '#2A2A32',
          900: '#141418',
          950: '#0D0D0F',
        }
      }
    }
  },
  plugins: []
}
