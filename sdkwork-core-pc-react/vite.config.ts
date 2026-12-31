import { defineConfig } from "vite";
import dts from "vite-plugin-dts";
import { resolve } from "node:path";

// Every public subpath is emitted as its own ESM/CJS entry, preserving module
// boundaries so shared runtime state (internal/runtimeState, etc.) stays a
// single instance across root and subpath imports.
const entries = {
  index: resolve(__dirname, "src/index.ts"),
  "app/index": resolve(__dirname, "src/app/index.ts"),
  "env/index": resolve(__dirname, "src/env/index.ts"),
  "hooks/index": resolve(__dirname, "src/hooks/index.ts"),
  "im/index": resolve(__dirname, "src/im/index.ts"),
  "preferences/index": resolve(__dirname, "src/preferences/index.ts"),
  "runtime/index": resolve(__dirname, "src/runtime/index.ts"),
  "vite/privateEnv": resolve(__dirname, "src/vite/privateEnv.ts")
};

const external = [
  /^react(\/|$)/,
  /^react-dom(\/|$)/,
  /^@sdkwork\//
];

export default defineConfig({
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: true,
    rollupOptions: {
      input: entries,
      external,
      // Keep every entry's public exports; app-mode builds default this to false.
      preserveEntrySignatures: "strict",
      output: [
        {
          format: "es",
          dir: "dist",
          preserveModules: true,
          preserveModulesRoot: "src",
          entryFileNames: "[name].js",
          chunkFileNames: "[name].js"
        },
        {
          format: "cjs",
          dir: "dist",
          preserveModules: true,
          preserveModulesRoot: "src",
          entryFileNames: "[name].cjs",
          chunkFileNames: "[name].cjs",
          exports: "named"
        }
      ]
    }
  },
  plugins: [
    dts({
      include: ["src"],
      outDir: "dist"
    })
  ]
});
