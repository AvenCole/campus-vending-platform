import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  base: process.env.VITE_BASE || "/",
  plugins: [vue(), tailwindcss()],
  server: { port: 5173, proxy: { "/api": "http://127.0.0.1:3011" } },
  build: { target: "esnext" },
});
