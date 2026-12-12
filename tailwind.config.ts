import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          bg: "#0b0b12",
          panel: "#151522",
          border: "#2a2a40",
          accent: "#8b5cf6",
          crimson: "#ef4444",
          gold: "#f59e0b",
        },
      },
    },
  },
  plugins: [],
};
export default config;
