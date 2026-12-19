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
        bg: {
          main: "#F6F4EE",
          card: "#FFFFFF",
          secondary: "#ECE8DE",
          subtle: "#E2DDD0",
          sidebar: "#162420",
          "sidebar-hover": "#1E312C",
          "sidebar-active": "#243B35",
        },
        ink: {
          primary: "#181D1A",
          secondary: "#525B56",
          muted: "#78827C",
          inverse: "#F5F3ED",
          "inverse-muted": "#9AB0A8",
        },
        border: {
          warm: "#E2DDD2",
          strong: "#C9C2B2",
          sidebar: "#263933",
        },
        accent: {
          olive: "#1E5647",
          "olive-hover": "#164236",
          sage: "#4E8B78",
          "sage-soft": "#E5F0EC",
          amber: "#C86D2D",
          "amber-hover": "#AD5B22",
          "amber-soft": "#FDF0E6",
          gold: "#D69E36",
        },
        status: {
          success: "#1B6B4A",
          "success-bg": "#E5F3EC",
          warning: "#A55E14",
          "warning-bg": "#FDF3E1",
          danger: "#B43B2E",
          "danger-bg": "#FCECE9",
        },
      },
      fontFamily: {
        sans: [
          '"Inter"',
          '"Segoe UI"',
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "sans-serif",
        ],
        mono: [
          '"JetBrains Mono"',
          '"Cascadia Code"',
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "monospace",
        ],
      },
      boxShadow: {
        card: "0 1px 2px rgba(22, 36, 32, 0.05), 0 1px 3px rgba(22, 36, 32, 0.03)",
        "card-hover":
          "0 4px 12px rgba(22, 36, 32, 0.07), 0 1px 3px rgba(22, 36, 32, 0.04)",
        elevated:
          "0 12px 32px rgba(22, 36, 32, 0.10), 0 2px 6px rgba(22, 36, 32, 0.05)",
      },
    },
  },
  plugins: [],
};

export default config;
