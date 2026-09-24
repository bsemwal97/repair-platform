/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          DEFAULT: '#14213D',
          50: '#EEF0F5',
          100: '#D7DCE7',
          300: '#8B96B3',
          500: '#3D4C74',
          700: '#1E2A4A',
          900: '#0B1226',
        },
        canvas: {
          DEFAULT: '#F6F3EC',
          50: '#FCFBF8',
          100: '#F6F3EC',
          200: '#EAE5D8',
        },
        amber: {
          DEFAULT: '#F5A300',
          50: '#FFF6E0',
          400: '#FFB733',
          500: '#F5A300',
          600: '#D68A00',
          700: '#A66B00',
        },
        circuit: {
          DEFAULT: '#1B7F4C',
          50: '#E7F5EC',
          500: '#1B7F4C',
          700: '#125A36',
        },
        signal: {
          DEFAULT: '#D6432D',
          50: '#FBE9E6',
          500: '#D6432D',
          700: '#A62F1D',
        },
        steel: {
          DEFAULT: '#5B6472',
          50: '#F3F2EF',
          100: '#E8E6DF',
          300: '#B7BAC0',
          500: '#5B6472',
          700: '#3A414C',
        },
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'sans-serif'],
        body: ['"Inter"', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'monospace'],
      },
      backgroundImage: {
        blueprint:
          'linear-gradient(rgba(20,33,61,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(20,33,61,0.06) 1px, transparent 1px)',
      },
      backgroundSize: {
        blueprint: '28px 28px',
      },
      boxShadow: {
        ticket: '0 1px 0 rgba(20,33,61,0.06), 0 8px 24px -12px rgba(20,33,61,0.25)',
      },
    },
  },
  plugins: [],
};
