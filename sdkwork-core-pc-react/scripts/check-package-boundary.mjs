import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const packageRoot = path.resolve(import.meta.dirname, "..");
const workspaceRoot = path.resolve(packageRoot, "..");
const packageJsonPath = path.join(packageRoot, "package.json");
const sourceRoot = path.join(packageRoot, "src");
const testRoot = path.join(packageRoot, "tests");

function collectSourceFiles(dir) {
  const entries = readdirSync(dir, {
    withFileTypes: true,
  });

  return entries.flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      return collectSourceFiles(fullPath);
    }

    return /\.(ts|tsx)$/.test(entry.name) ? [fullPath] : [];
  });
}

const sourceFiles = collectSourceFiles(sourceRoot);
const offenders = [];

for (const filePath of sourceFiles) {
  const contents = readFileSync(filePath, "utf8");
  const matches = contents.matchAll(/from\s+["'](\.{1,2}\/[^"']+\.ts)["']/g);

  for (const match of matches) {
    offenders.push(`${path.relative(packageRoot, filePath)} -> ${match[1]}`);
  }
}

assert.deepEqual(
  offenders,
  [],
  `Source files must not use relative .ts import specifiers.\n${offenders.join("\n")}`,
);

const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf8"));
const rootExport = packageJson.exports?.["."] ?? {};
const rootExportKeys = Object.keys(rootExport);
const requireIndex = rootExportKeys.indexOf("require");
const defaultIndex = rootExportKeys.indexOf("default");

assert.notEqual(requireIndex, -1, "Root exports must expose a require condition.");
assert.notEqual(defaultIndex, -1, "Root exports must expose a default condition.");
assert.ok(
  requireIndex < defaultIndex,
  `Root exports must place require before default. Current order: ${rootExportKeys.join(", ")}`,
);

const deprecatedBrand = `open${"chat"}`;
const deprecatedPackageScope = `@${deprecatedBrand}/`;
const deprecatedPattern = new RegExp(`${deprecatedBrand}|${deprecatedPackageScope}`, "i");
const deprecatedReferenceFiles = [
  path.join(workspaceRoot, "package.json"),
  path.join(workspaceRoot, "pnpm-workspace.yaml"),
  packageJsonPath,
  path.join(packageRoot, "README.md"),
  path.join(packageRoot, "vite.config.ts"),
  path.join(packageRoot, "vitest.config.ts"),
  ...collectSourceFiles(sourceRoot),
  ...collectSourceFiles(testRoot),
];
const deprecatedReferenceOffenders = deprecatedReferenceFiles
  .filter((filePath) => deprecatedPattern.test(readFileSync(filePath, "utf8")))
  .map((filePath) => path.relative(workspaceRoot, filePath));

assert.deepEqual(
  deprecatedReferenceOffenders,
  [],
  `Workspace metadata and source files must not reference deprecated chat packages.\n${deprecatedReferenceOffenders.join("\n")}`,
);

const privateGeneratedPackage = `@sdkwork-${"internal"}/im-sdk-generated`;
const privateGeneratedPackageFiles = [
  path.join(workspaceRoot, "package.json"),
  path.join(workspaceRoot, "pnpm-workspace.yaml"),
  packageJsonPath,
  path.join(packageRoot, "vite.config.ts"),
  path.join(packageRoot, "vitest.config.ts"),
];
const privateGeneratedPackageOffenders = privateGeneratedPackageFiles
  .filter((filePath) => readFileSync(filePath, "utf8").includes(privateGeneratedPackage))
  .map((filePath) => path.relative(workspaceRoot, filePath));

assert.deepEqual(
  privateGeneratedPackageOffenders,
  [],
  `Consumer metadata must not expose the private generated IM package.\n${privateGeneratedPackageOffenders.join("\n")}`,
);

const retiredImSdkReferenceFiles = [
  path.join(workspaceRoot, "package.json"),
  path.join(workspaceRoot, "pnpm-workspace.yaml"),
  packageJsonPath,
  path.join(packageRoot, "README.md"),
  path.join(packageRoot, "vite.config.ts"),
  path.join(packageRoot, "vitest.config.ts"),
  ...collectSourceFiles(sourceRoot),
  ...collectSourceFiles(testRoot),
];
const retiredImSdkPatterns = [
  /@sdkwork\/im-sdk/u,
  /sdkwork-im\/sdks\/sdkwork-im-sdk/u,
  new RegExp(`\\bIm${"Sdk"}Client\\b`, "u"),
];
const retiredImSdkOffenders = retiredImSdkReferenceFiles.flatMap((filePath) => {
  const contents = readFileSync(filePath, "utf8");
  return retiredImSdkPatterns
    .filter((pattern) => pattern.test(contents))
    .map((pattern) => `${path.relative(workspaceRoot, filePath)}: ${pattern.source}`);
});

assert.deepEqual(
  retiredImSdkOffenders,
  [],
  `Desktop core must not depend on the retired IM SDK runtime.\n${retiredImSdkOffenders.join("\n")}`,
);

const rootRuntimeAndHooksFiles = [
  path.join(packageRoot, "src", "index.ts"),
  path.join(packageRoot, "src", "hooks", "index.ts"),
  path.join(packageRoot, "src", "runtime", "index.ts"),
];
const imRuntimeBoundaryPatterns = [
  /["']\.\/im\/index["']/u,
  /["']\.\.\/im\/index["']/u,
  /\buseImClient\b/u,
  /\bgetImClient\b/u,
  /\bapplyRuntimeSessionToImClient\b/u,
  /\bclearImClientSession\b/u,
  /\bgetImConnectionState\b/u,
  /\bsubscribeImConnectionState\b/u,
];
const imRuntimeBoundaryOffenders = rootRuntimeAndHooksFiles.flatMap((filePath) => {
  const contents = readFileSync(filePath, "utf8");
  return imRuntimeBoundaryPatterns
    .filter((pattern) => pattern.test(contents))
    .map((pattern) => `${path.relative(workspaceRoot, filePath)}: ${pattern.source}`);
});

assert.deepEqual(
  imRuntimeBoundaryOffenders,
  [],
  `Root desktop runtime and hooks must not expose IM-specific runtime APIs.\n${imRuntimeBoundaryOffenders.join("\n")}`,
);

const rtcSdkPackage = `@sdkwork/${"rtc-sdk"}`;
const sdkworkRtcPath = `sdkwork-${"rtc"}`;
const rtcAggregationReferenceFiles = [
  path.join(workspaceRoot, "package.json"),
  path.join(workspaceRoot, "pnpm-workspace.yaml"),
  packageJsonPath,
  path.join(packageRoot, "README.md"),
  path.join(packageRoot, "vite.config.ts"),
  path.join(packageRoot, "vitest.config.ts"),
];
const rtcAggregationOffenders = rtcAggregationReferenceFiles.flatMap((filePath) => {
  const contents = readFileSync(filePath, "utf8");
  return [rtcSdkPackage, sdkworkRtcPath].flatMap((token) =>
    contents.includes(token) ? [`${path.relative(workspaceRoot, filePath)}: ${token}`] : [],
  );
});

assert.deepEqual(
  rtcAggregationOffenders,
  [],
  `Desktop core metadata must not aggregate the RTC SDK.\n${rtcAggregationOffenders.join("\n")}`,
);

const runtimeSdkDependencies = [
  "@sdkwork/sdk-common",
];
// PACKAGE_PUBLISH_SPEC.md §4.3 / PNPM_WORKSPACE_DEPENDENCY_SPEC.md §1: sibling
// packages are declared as workspace:* locally and pnpm pack rewrites them to a
// concrete semver range in the published tarball. Only non-portable specifiers
// (file:, link:, portal:, relative paths, git/URL specifiers) are forbidden.
const legacyRuntimeSpecifierPatterns = [/^file:/u, /^link:/u, /^portal:/u, /^\.{1,2}\//u, /^https?:/u, /^git\+/u];
const allowedRuntimeSpecifierPatterns = [/^workspace:(\*|\^|~)?$/u, /^[\^~]?\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/u];
const workspaceRuntimeDependencyOffenders = runtimeSdkDependencies
  .map((dependencyName) => ({
    dependencyName,
    specifier: packageJson.dependencies?.[dependencyName] ?? "",
  }))
  .filter(({ specifier }) =>
    legacyRuntimeSpecifierPatterns.some((pattern) => pattern.test(specifier))
    || !allowedRuntimeSpecifierPatterns.some((pattern) => pattern.test(specifier)),
  )
  .map(({ dependencyName, specifier }) => `${dependencyName}: ${specifier || "(missing)"}`);

assert.deepEqual(
  workspaceRuntimeDependencyOffenders,
  [],
  `Runtime SDK dependencies must be portable across consumer workspaces and npm installs.\n${workspaceRuntimeDependencyOffenders.join("\n")}`,
);

const genericAppSdkPackage = `@sdkwork/${"app-sdk"}`;
const genericAppSdkPath = `sdkwork-${"app"}-sdk`;
const legacySpringAppApiPath = `spring-ai-plus-${"app"}-api`;
const genericAppSdkReferenceFiles = [
  path.join(workspaceRoot, "package.json"),
  path.join(workspaceRoot, "pnpm-workspace.yaml"),
  packageJsonPath,
  path.join(packageRoot, "vite.config.ts"),
  path.join(packageRoot, "vitest.config.ts"),
  ...collectSourceFiles(sourceRoot),
  ...collectSourceFiles(testRoot),
];
const genericAppSdkTokens = [
  genericAppSdkPackage,
  genericAppSdkPath,
  legacySpringAppApiPath,
];
const genericAppSdkOffenders = genericAppSdkReferenceFiles.flatMap((filePath) => {
  const contents = readFileSync(filePath, "utf8");
  return genericAppSdkTokens.flatMap((token) =>
    contents.includes(token) ? [`${path.relative(workspaceRoot, filePath)}: ${token}`] : [],
  );
});

assert.deepEqual(
  genericAppSdkOffenders,
  [],
  `Desktop core must not depend on the retired generic app SDK.\n${genericAppSdkOffenders.join("\n")}`,
);

console.log("@sdkwork/core-pc-react package boundary is valid.");
