/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: [
    "./pages/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./app/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        sidebar: {
          bg: "#1a2744",
          hover: "#223366",
          active: "#2563eb",
          text: "#94a3b8",
          "text-active": "#ffffff",
        },
      },
    },
  },
  plugins: [],
};

