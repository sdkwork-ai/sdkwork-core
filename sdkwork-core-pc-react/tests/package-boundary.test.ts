import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

function collectSourceFiles(dir: string): string[] {
  const entries = readdirSync(dir, {
    withFileTypes: true,
  });

  return entries.flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      return collectSourceFiles(fullPath);
    }

    if (!entry.isFile()) {
      return [];
    }

    return /\.(ts|tsx)$/.test(entry.name) ? [fullPath] : [];
  });
}

describe("@sdkwork/core-pc-react package boundary", () => {
  const packageRoot = path.resolve(import.meta.dirname, "..");
  const workspaceRoot = path.resolve(packageRoot, "..");
  const packageJsonPath = path.join(packageRoot, "package.json");
  const sourceRoot = path.join(packageRoot, "src");

  test("source files do not use relative .ts import specifiers", () => {
    const sourceFiles = collectSourceFiles(sourceRoot);
    const offenders: string[] = [];

    for (const filePath of sourceFiles) {
      const contents = readFileSync(filePath, "utf8");
      const matches = contents.matchAll(/from\s+["'](\.{1,2}\/[^"']+\.ts)["']/g);

      for (const match of matches) {
        offenders.push(`${path.relative(packageRoot, filePath)} -> ${match[1]}`);
      }
    }

    expect(offenders).toEqual([]);
  });

  test("root exports place require before default when both are present", () => {
    const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf8")) as {
      exports?: Record<string, Record<string, string>>;
    };
    const rootExport = packageJson.exports?.["."] ?? {};
    const rootExportKeys = Object.keys(rootExport);
    const requireIndex = rootExportKeys.indexOf("require");
    const defaultIndex = rootExportKeys.indexOf("default");

    expect(requireIndex).not.toBe(-1);
    expect(defaultIndex).not.toBe(-1);
    expect(requireIndex).toBeLessThan(defaultIndex);
  });

  test("workspace metadata and source files do not reference deprecated chat packages", () => {
    const deprecatedBrand = `open${"chat"}`;
    const deprecatedPackageScope = `@${deprecatedBrand}/`;
    const deprecatedPattern = new RegExp(`${deprecatedBrand}|${deprecatedPackageScope}`, "i");
    const files = [
      path.join(workspaceRoot, "package.json"),
      path.join(workspaceRoot, "pnpm-workspace.yaml"),
      path.join(packageRoot, "package.json"),
      path.join(packageRoot, "README.md"),
      path.join(packageRoot, "vite.config.ts"),
      path.join(packageRoot, "vitest.config.ts"),
      ...collectSourceFiles(sourceRoot),
      ...collectSourceFiles(path.join(packageRoot, "tests"))
    ];
    const offenders = files
      .map((filePath) => ({
        filePath,
        contents: readFileSync(filePath, "utf8")
      }))
      .filter(({ contents }) => deprecatedPattern.test(contents))
      .map(({ filePath }) => path.relative(workspaceRoot, filePath));

    expect(offenders).toEqual([]);
  });

  test("consumer metadata does not expose the private generated IM package", () => {
    const privateGeneratedPackage = `@sdkwork-${"internal"}/im-sdk-generated`;
    const files = [
      path.join(workspaceRoot, "package.json"),
      path.join(workspaceRoot, "pnpm-workspace.yaml"),
      path.join(packageRoot, "package.json"),
      path.join(packageRoot, "vite.config.ts"),
      path.join(packageRoot, "vitest.config.ts")
    ];
    const offenders = files
      .filter((filePath) => readFileSync(filePath, "utf8").includes(privateGeneratedPackage))
      .map((filePath) => path.relative(workspaceRoot, filePath));

    expect(offenders).toEqual([]);
  });

  test("desktop core does not depend on the retired IM SDK runtime", () => {
    const files = [
      path.join(workspaceRoot, "package.json"),
      path.join(workspaceRoot, "pnpm-workspace.yaml"),
      path.join(packageRoot, "package.json"),
      path.join(packageRoot, "README.md"),
      path.join(packageRoot, "vite.config.ts"),
      path.join(packageRoot, "vitest.config.ts"),
      ...collectSourceFiles(sourceRoot),
      ...collectSourceFiles(path.join(packageRoot, "tests"))
    ];
    const retiredPatterns = [
      /@sdkwork\/im-sdk/u,
      /craw-chat\/sdks\/sdkwork-im-sdk/u,
      new RegExp(`\\bIm${"Sdk"}Client\\b`, "u")
    ];
    const offenders = files.flatMap((filePath) => {
      const contents = readFileSync(filePath, "utf8");

      return retiredPatterns
        .filter((pattern) => pattern.test(contents))
        .map((pattern) => `${path.relative(workspaceRoot, filePath)}: ${pattern.source}`);
    });

    expect(offenders).toEqual([]);
  });

  test("root desktop runtime and hooks do not expose IM-specific runtime APIs", () => {
    const rootIndexPath = path.join(packageRoot, "src", "index.ts");
    const hooksIndexPath = path.join(packageRoot, "src", "hooks", "index.ts");
    const runtimeIndexPath = path.join(packageRoot, "src", "runtime", "index.ts");
    const files = [
      rootIndexPath,
      hooksIndexPath,
      runtimeIndexPath
    ];
    const imRuntimePatterns = [
      /["']\.\/im\/index["']/u,
      /["']\.\.\/im\/index["']/u,
      /\buseImClient\b/u,
      /\bgetImClient\b/u,
      /\bapplyRuntimeSessionToImClient\b/u,
      /\bclearImClientSession\b/u,
      /\bgetImConnectionState\b/u,
      /\bsubscribeImConnectionState\b/u
    ];
    const offenders = files.flatMap((filePath) => {
      const contents = readFileSync(filePath, "utf8");

      return imRuntimePatterns
        .filter((pattern) => pattern.test(contents))
        .map((pattern) => `${path.relative(workspaceRoot, filePath)}: ${pattern.source}`);
    });

    expect(offenders).toEqual([]);
  });

  test("desktop core metadata does not aggregate the RTC SDK", () => {
    const rtcSdkPackage = `@sdkwork/${"rtc-sdk"}`;
    const sdkworkRtcPath = `sdkwork-${"rtc"}`;
    const files = [
      path.join(workspaceRoot, "package.json"),
      path.join(workspaceRoot, "pnpm-workspace.yaml"),
      path.join(packageRoot, "package.json"),
      path.join(packageRoot, "README.md"),
      path.join(packageRoot, "vite.config.ts"),
      path.join(packageRoot, "vitest.config.ts")
    ];
    const offenders = files.flatMap((filePath) => {
      const contents = readFileSync(filePath, "utf8");

      return [
        rtcSdkPackage,
        sdkworkRtcPath
      ].flatMap((token) =>
        contents.includes(token)
          ? [`${path.relative(workspaceRoot, filePath)}: ${token}`]
          : []
      );
    });

    expect(offenders).toEqual([]);
  });

  test("runtime SDK dependencies declare a portable specifier (workspace protocol or registry semver)", () => {
    const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf8")) as {
      dependencies?: Record<string, string>;
    };
    const runtimeSdkDependencies = [
      "@sdkwork/sdk-common"
    ];
    // PACKAGE_PUBLISH_SPEC.md §4.3 / PNPM_WORKSPACE_DEPENDENCY_SPEC.md §1:
    // sibling packages are declared as workspace:* locally and pnpm pack rewrites
    // them to a concrete semver range in the published tarball, so `workspace:`
    // is the valid local form. Only non-portable specifiers are forbidden.
    const legacySpecifierPatterns = [/^file:/u, /^link:/u, /^portal:/u, /^\.{1,2}\//u, /^https?:/u, /^git\+/u];
    const allowedSpecifierPatterns = [/^workspace:(\*|\^|~)?$/u, /^[\^~]?\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/u];
    const offenders = runtimeSdkDependencies
      .map((dependencyName) => ({
        dependencyName,
        specifier: packageJson.dependencies?.[dependencyName] ?? ""
      }))
      .filter(({ specifier }) =>
        legacySpecifierPatterns.some((pattern) => pattern.test(specifier))
        || !allowedSpecifierPatterns.some((pattern) => pattern.test(specifier))
      )
      .map(({ dependencyName, specifier }) => `${dependencyName}: ${specifier || "(missing)"}`);

    expect(offenders).toEqual([]);
  });

  test("desktop core does not depend on the retired generic app SDK", () => {
    const genericAppSdkPackage = `@sdkwork/${"app-sdk"}`;
    const genericAppSdkPath = `sdkwork-${"app"}-sdk`;
    const legacySpringAppApiPath = `spring-ai-plus-${"app"}-api`;
    const files = [
      path.join(workspaceRoot, "package.json"),
      path.join(workspaceRoot, "pnpm-workspace.yaml"),
      path.join(packageRoot, "package.json"),
      path.join(packageRoot, "vite.config.ts"),
      path.join(packageRoot, "vitest.config.ts"),
      ...collectSourceFiles(sourceRoot),
      ...collectSourceFiles(path.join(packageRoot, "tests"))
    ];
    const forbiddenTokens = [
      genericAppSdkPackage,
      genericAppSdkPath,
      legacySpringAppApiPath
    ];
    const offenders = files.flatMap((filePath) => {
      const contents = readFileSync(filePath, "utf8");

      return forbiddenTokens.flatMap((token) =>
        contents.includes(token)
          ? [`${path.relative(workspaceRoot, filePath)}: ${token}`]
          : []
      );
    });

    expect(offenders).toEqual([]);
  });
});
