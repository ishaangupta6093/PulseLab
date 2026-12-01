import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: { extend: { colors: { border: "#e9ebef", primary: "#4263eb", background: "#fbfbfc", foreground: "#20242c" }, borderRadius: { lg: "8px", md: "6px", sm: "4px" } } },
  plugins: [],
};

export default config;
