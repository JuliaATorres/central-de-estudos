/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#A63870',
          hover: '#852857',
        },
        rosa: {
          antigo: '#DBA0BD',
          suave: '#F2D2E1',
        },
        background: '#FAF3F7',
        surface: '#FFFDFE',
        text: '#382A34',
      },
      fontFamily: {
        sans: ['Poppins', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        'soft': '0 2px 8px rgba(166, 56, 112, 0.08)',
        'card': '0 4px 16px rgba(166, 56, 112, 0.1)',
        'elevated': '0 8px 24px rgba(166, 56, 112, 0.12)',
      },
      borderRadius: {
        'xl': '1rem',
        '2xl': '1.5rem',
      },
    },
  },
  plugins: [],
}