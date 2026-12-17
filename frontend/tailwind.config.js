/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,jsx}',
  ],
  theme: {
    extend: {
      colors: {
        ink: '#17223b',
        brand: '#2563eb',
      },
    },
  },
  plugins: [],
};