import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

// Output stays in build/ so scripts/sync-ui.sh and the Dockerfile are unchanged.
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  server: { port: 3000, proxy: { "/api": { target: "http://localhost:5090", changeOrigin: true, ws: true } } },
  build: { outDir: "build", emptyOutDir: true, sourcemap: false },
});
