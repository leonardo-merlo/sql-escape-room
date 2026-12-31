import { defineConfig } from "vite";

export default defineConfig({
  // PGlite loads its own .wasm and .data files; pre-bundling breaks those paths.
  optimizeDeps: { exclude: ["@electric-sql/pglite"] },
});
