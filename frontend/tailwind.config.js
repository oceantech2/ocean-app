/**
 * Design system Ocean (mesmos tokens da landing — frontend/scripts/site-css/site.css).
 * Navy #374c68 · Accent #359cef · Secondary #2976b1 · Surface #f1f3f5 · Tint #eef2f6
 * Fontes: Inter (texto) + Poppins (títulos).
 */
module.exports = {
  darkMode: 'class',
  content: [
    "./index.html",
    "./proposal.html",
    "./src/**/*.{js,ts,jsx,tsx}",
    "!./src/site/**",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Poppins', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        // Tokens semânticos do DS
        navy: { DEFAULT: '#374c68', night: '#131b24', deep: '#263343' },
        accent: { DEFAULT: '#359cef', soft: '#b8ddf8', strong: '#2976b1' },
        surface: '#f1f3f5',
        tint: '#eef2f6',
        line: '#cccccc',
        // "ocean" legado -> escala do DS (login/painel antigos passam a seguir a landing)
        ocean: {
          50: '#eef2f6',
          600: '#2976b1',
          700: '#374c68',
          800: '#2d3f57',
          900: '#263343',
        },
        // "blue" usado em todo o ERP -> escala do DS (botões, links, foco)
        blue: {
          50: '#eef2f6',
          100: '#dbeaf7',
          200: '#b8ddf8',
          300: '#7fb8ec',
          400: '#5aaef2',
          500: '#359cef',
          600: '#2976b1',
          700: '#374c68',
          800: '#2d3f57',
          900: '#263343',
        },
      },
    },
  },
  plugins: [],
}
