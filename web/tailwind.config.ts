import type { Config } from "tailwindcss";

/**
 * Design tokens ported 1:1 từ client/src/style.css (@theme của Tailwind v4)
 * sang cú pháp config của Tailwind v3 — giữ nguyên tên + giá trị màu để
 * mọi class trong code Vue cũ (bg-natural-white, text-light-charcoal, ...)
 * hoạt động y hệt sau khi chuyển sang Next.js.
 */
const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        // === allbirds palette, verbatim ===
        black: "#212121",
        white: "#fff",
        "natural-white": {
          DEFAULT: "#e0dacf",
          60: "#ece9e2",
          25: "#f5f4f1",
        },
        midnight: "#03143b",
        charcoal: "#52525b",
        "light-charcoal": {
          DEFAULT: "#575757",
          30: "#57575730",
          70: "#575757b3",
        },
        red: "#9c0f0f",
        "sale-red": "#9c0f0f",
        stroke: "#cdcdcd",
        khaki: "#443828",
        green: "#10714e",
        primary: "#212121",
        // === earth tones (earth-tones.css) ===
        "slate-blue": "#5c6b7a",
        "charcoal-tile": "#4a4a4a",
        taupe: "#8c7b6c",
        "sage-green": "#7a8b6e",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        serif: ["var(--font-serif)", "ui-serif", "serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      fontSize: {
        "fluid-xs": "clamp(0.7rem, 0.6627rem + 0.312vw, 0.884rem)",
        "fluid-sm": "clamp(0.875rem, 0.7991rem + 0.5443vw, 1.25rem)",
        "fluid-md": "clamp(1.0938rem, 0.9573rem + 0.8988vw, 1.7675rem)",
        "fluid-lg": "clamp(1.3672rem, 1.1379rem + 1.4323vw, 2.4992rem)",
        "fluid-xl": "clamp(1.709rem, 1.3394rem + 2.2266vw, 3.5339rem)",
      },
      borderRadius: {
        DEFAULT: "20px",
      },
      screens: {
        xl: "80rem",
      },
      transitionTimingFunction: {
        snappy: "cubic-bezier(0.2, 0, 0, 1)",
        "sine-in": "cubic-bezier(0.12, 0, 0.39, 0)",
        "sine-out": "cubic-bezier(0.61, 1, 0.88, 1)",
        "sine-in-out": "cubic-bezier(0.37, 0, 0.63, 1)",
      },
      backgroundImage: {
        "earth-overlay":
          "linear-gradient(135deg, rgba(0,0,0,0.35) 0%, rgba(0,0,0,0.1) 100%)",
      },
      keyframes: {
        slideIn: {
          from: { transform: "translateX(100%)", opacity: "0" },
        },
        slideOut: {
          to: { transform: "translateX(100%)", opacity: "0" },
        },
      },
      animation: {
        "toast-in": "slideIn 0.3s cubic-bezier(0.2, 0, 0, 1)",
        "toast-out": "slideOut 0.2s ease-in forwards",
      },
    },
  },
  plugins: [],
};

export default config;
