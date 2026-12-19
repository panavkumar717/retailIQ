import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: {
          main: "rgb(var(--bg-main) / <alpha-value>)",
          card: "rgb(var(--bg-card) / <alpha-value>)",
          secondary: "rgb(var(--bg-secondary) / <alpha-value>)",
          subtle: "rgb(var(--bg-subtle) / <alpha-value>)",
          sidebar: "rgb(var(--bg-sidebar) / <alpha-value>)",
          "sidebar-hover": "rgb(var(--bg-sidebar-hover) / <alpha-value>)",
          "sidebar-active": "rgb(var(--bg-sidebar-active) / <alpha-value>)",
        },
        ink: {
          primary: "rgb(var(--ink-primary) / <alpha-value>)",
          secondary: "rgb(var(--ink-secondary) / <alpha-value>)",
          muted: "rgb(var(--ink-muted) / <alpha-value>)",
          inverse: "rgb(var(--ink-inverse) / <alpha-value>)",
          "inverse-muted": "rgb(var(--ink-inverse-muted) / <alpha-value>)",
        },
        border: {
          warm: "rgb(var(--border-warm) / <alpha-value>)",
          strong: "rgb(var(--border-strong) / <alpha-value>)",
          sidebar: "rgb(var(--border-sidebar) / <alpha-value>)",
        },
        accent: {
          olive: "rgb(var(--accent-olive) / <alpha-value>)",
          "olive-hover": "rgb(var(--accent-olive-hover) / <alpha-value>)",
          sage: "rgb(var(--accent-sage) / <alpha-value>)",
          "sage-soft": "rgb(var(--accent-sage-soft) / <alpha-value>)",
          amber: "rgb(var(--accent-amber) / <alpha-value>)",
          "amber-hover": "rgb(var(--accent-amber-hover) / <alpha-value>)",
          "amber-soft": "rgb(var(--accent-amber-soft) / <alpha-value>)",
          gold: "rgb(var(--accent-gold) / <alpha-value>)",
        },
        status: {
          success: "rgb(var(--status-success) / <alpha-value>)",
          "success-bg": "rgb(var(--status-success-bg) / <alpha-value>)",
          warning: "rgb(var(--status-warning) / <alpha-value>)",
          "warning-bg": "rgb(var(--status-warning-bg) / <alpha-value>)",
          danger: "rgb(var(--status-danger) / <alpha-value>)",
          "danger-bg": "rgb(var(--status-danger-bg) / <alpha-value>)",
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
        card: "0 1px 2px rgba(17, 24, 39, 0.04), 0 1px 3px rgba(17, 24, 39, 0.03)",
        "card-hover":
          "0 8px 20px -4px rgba(17, 24, 39, 0.07), 0 2px 6px -1px rgba(17, 24, 39, 0.03)",
        elevated:
          "0 16px 36px -8px rgba(17, 24, 39, 0.12), 0 4px 12px -2px rgba(17, 24, 39, 0.05)",
      },
    },
  },
  plugins: [],
};

export default config;
