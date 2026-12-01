module.exports = {
  content: {
    relative: true,
    files: [
      '../страница с оцениванием фильмов/template.html',
      '../movie_parser/render.py',
      '../kinodrop-film.js',
    ],
  },
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brandDark: '#08090d',
        surfaceBg: '#10131a',
        surfaceCard: '#151922',
        surfaceBorder: 'rgba(255, 255, 255, 0.08)',
        brandGray: '#E5E7EB',
        cardBg: '#161a24',
        starYellow: '#FBBF24',
        oscarGold: '#f5c518',
      },
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [require('@tailwindcss/forms'), require('@tailwindcss/container-queries')],
};
