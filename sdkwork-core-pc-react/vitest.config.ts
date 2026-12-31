import { defineConfig } from "vitest/config";

// Runtime sibling packages (@sdkwork/sdk-common) resolve through the pnpm
// workspace link declared in the repository-root pnpm-workspace.yaml, so tests
// exercise the same built dist entry points that npm consumers install.
export default defineConfig({
  test: {
    environment: "jsdom",
    globals: true
  }
});
