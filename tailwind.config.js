/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: '#10B981',
          dark: '#059669',
          deep: '#047857',
          soft: '#ECFDF5',
          text: '#065F46',
        },
        canvas: '#F8FAFC',
        whatsapp: {
          bubble: '#DCF8C6',
          bg: '#EFEAE2',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"Source Code Pro"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
