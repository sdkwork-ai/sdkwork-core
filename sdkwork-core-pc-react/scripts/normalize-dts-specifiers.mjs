import fs from "node:fs";
import path from "node:path";

// tsc emits extensionless relative specifiers in .d.ts while the bundled .js
// output uses explicit `.js` extensions. Under `moduleResolution: nodenext` /
// `node16` (package `type: module`), extensionless relative imports in .d.ts are
// unresolvable, so `export * from './runtime/index'` collapses to an empty
// module and consumers lose every root type. Rewrite every relative specifier
// in dist/**/*.d.ts to the emitted file (`./x.js`, `./x/index.js`).

const packageRoot = path.resolve(import.meta.dirname, "..");
const distRoot = path.join(packageRoot, "dist");
const SPECIFIER = /((?:from|import\()\s*)(["'])(\.[^"']*)\2/gu;

const warnings = [];
let rewritten = 0;

function resolveTarget(specifierDir, specifier) {
  const candidate = path.resolve(specifierDir, specifier);

  if (fs.existsSync(`${candidate}.d.ts`)) {
    return `${specifier}.js`;
  }

  if (fs.existsSync(path.join(candidate, "index.d.ts"))) {
    return `${specifier}/index.js`;
  }

  return null;
}

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      walk(fullPath);
      continue;
    }

    if (!entry.name.endsWith(".d.ts")) {
      continue;
    }

    const original = fs.readFileSync(fullPath, "utf8");
    const updated = original.replace(SPECIFIER, (match, prefix, quote, specifier) => {
      if (/\.[cm]?js$|\.json$|\.d\.ts$/u.test(specifier)) {
        return match;
      }

      const rewrittenSpecifier = resolveTarget(path.dirname(fullPath), specifier);

      if (!rewrittenSpecifier) {
        warnings.push(`${path.relative(distRoot, fullPath)}: unresolved relative specifier ${specifier}`);
        return match;
      }

      if (rewrittenSpecifier !== specifier) {
        rewritten += 1;
      }

      return `${prefix}${quote}${rewrittenSpecifier}${quote}`;
    });

    if (updated !== original) {
      fs.writeFileSync(fullPath, updated, "utf8");
    }
  }
}

if (fs.existsSync(distRoot)) {
  walk(distRoot);
}

console.log(`[normalize-dts-specifiers] rewrote ${rewritten} relative specifier(s) in dist/**/*.d.ts`);
for (const warning of warnings) {
  console.warn(`  ! ${warning}`);
}
if (warnings.length > 0) {
  process.exitCode = 1;
}
