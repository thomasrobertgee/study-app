import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        surface: {
          950: "#09090B",
          900: "#111216",
          850: "#181A20",
          800: "#1F222A",
          700: "#2A2E39",
        },
        ink: {
          primary: "#F4F5F7",
          secondary: "#A1A7B5",
          muted: "#6C7280",
        },
        signal: {
          DEFAULT: "#E11D48",
          hover: "#F43F5E",
          muted: "#4C0519",
        },
        amber: {
          alert: "#F59E0B",
        },
        emerald: {
          verified: "#10B981",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
