/** Design tokens: calm mint / forest / lime palette from the brief. */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        mint: '#EFFFF6',
        forest: { DEFAULT: '#075447', dark: '#053D33' },
        lime: '#D9FF70',
        ink: '#183B34',
        muted: '#5E7A72',
        line: '#D3E6DC',
      },
      fontFamily: {
        serif: ['Fraunces', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
