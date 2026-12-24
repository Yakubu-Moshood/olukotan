import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Which build this is: shown in Settings, and published as version.json so an open copy can tell that a newer one is out.
const build = { time: new Date().toISOString(), commit: (process.env.GITHUB_SHA ?? "local").slice(0, 7) };
const versionFile = { name: "olukotan-version", apply: "build", generateBundle() { this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify(build) }); } };

export default defineConfig({
  base: "./",
  plugins: [react(), versionFile],
  define: { __OLUKOTAN_BUILD__: JSON.stringify(build) },
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    // Rust build output changes constantly and Windows locks it while compiling; Vite must not watch it.
    watch: { ignored: ["**/src-tauri/**"] },
  },
  envPrefix: ["VITE_", "TAURI_"],
  build: { target: "es2021", minify: process.env.TAURI_DEBUG ? false : "esbuild", sourcemap: Boolean(process.env.TAURI_DEBUG) },
});
