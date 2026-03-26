/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      borderRadius: {
        lg: "0px",
        md: "0px",
        sm: "0px",
        DEFAULT: "0px",
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        // The Bauhaus Palette (Historical codes)
        "bauhaus-red": "#E93F33",   // Urgent / Action
        "bauhaus-blue": "#0051BA",  // Structure / Information
        "bauhaus-yellow": "#FCDD09", // Highlight / Input
        "bauhaus-gray": "#F0F0F0",   // Neutral backgrounds
      },
      fontFamily: {
        sans: ["Inter", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
      },
      boxShadow: {
        // A hard shadow for depth without softness
        'hard': '4px 4px 0px 0px rgba(0,0,0,1)', 
      },
    },
  },
  plugins: [],
}