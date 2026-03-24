import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}"
  ],
  theme: {
    extend: {
      colors: {
        paper: "#f5efe1",
        ink: "#1f2937",
        coral: "#f46d43",
        ochre: "#e7b55d",
        sea: "#5e8b7e",
        slate: "#667085"
      },
      boxShadow: {
        card: "0 20px 45px rgba(31, 41, 55, 0.14)"
      },
      fontFamily: {
        sans: [
          "\"IBM Plex Sans KR\"",
          "\"Segoe UI\"",
          "sans-serif"
        ]
      }
    }
  },
  plugins: []
};

export default config;
