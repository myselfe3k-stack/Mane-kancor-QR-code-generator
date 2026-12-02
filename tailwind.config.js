/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#f1f8ec",
          100: "#ddefd0",
          200: "#bfe0a6",
          300: "#98cc72",
          400: "#76b74c",
          500: "#559c33",
          600: "#2f7d2c",
          700: "#1f6529",
          800: "#175024",
          900: "#103e1d",
          950: "#0a2a14",
        },
        lime: { brand: "#8dc63f" },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
};
