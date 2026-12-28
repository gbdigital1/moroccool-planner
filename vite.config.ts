import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({ plugins: [react()], // The glass relies on newer CSS that some minifiers rewrite, so the stylesheet ships as written.
  build: { cssMinify: false, chunkSizeWarningLimit: 1200 } });
