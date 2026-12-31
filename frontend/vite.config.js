import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";
export default defineConfig(({ mode }) => ({
  define: { __AETHER_DEMO__: JSON.stringify(mode === "demo") },
  base: "./",
  optimizeDeps: { entries: ["index.html"] },
  plugins: [react(), ...(mode === "demo" ? [viteSingleFile()] : [])],
  build: {
    rollupOptions:
      mode === "demo"
        ? {}
        : {
            output: {
              manualChunks(id) {
                if (
                  id.includes("node_modules/") &&
                  /\/(motion|motion-dom|framer-motion)\//.test(id)
                )
                  return "motion";
              },
            },
          },
    outDir: mode === "demo" ? "demo-dist" : "dist",
  },
}));
