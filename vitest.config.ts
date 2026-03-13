import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      enabled: false,
      provider: "v8",
      reporter: ["text", "html"],
    },
    environment: "node",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
  },
});
