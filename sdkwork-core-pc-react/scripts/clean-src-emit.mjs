import fs from "node:fs";
import path from "node:path";

// Compiled artifacts must never live next to TypeScript sources: Vite resolves
// `../env` to `src/env/index.js` before `src/env/index.ts`, so a stray tsc emit
// silently shadows the real source and produces duplicate `index2` chunks in
// dist (and ships stale code). Remove untracked emit output before every build.

const packageRoot = path.resolve(import.meta.dirname, "..");
const sourceRoot = path.join(packageRoot, "src");
const EMIT_ARTIFACT = /\.(?:js|js\.map|mjs|cjs|d\.ts|d\.ts\.map)$/u;

const removed = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      walk(fullPath);
      continue;
    }

    if (EMIT_ARTIFACT.test(entry.name)) {
      fs.rmSync(fullPath, { force: true });
      removed.push(path.relative(packageRoot, fullPath));
    }
  }
}

if (fs.existsSync(sourceRoot)) {
  walk(sourceRoot);
}

if (removed.length > 0) {
  console.log(`[clean-src-emit] removed ${removed.length} stray emit artifact(s) from src/`);
  for (const file of removed) {
    console.log(`  - ${file}`);
  }
}
