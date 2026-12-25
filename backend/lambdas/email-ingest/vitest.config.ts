import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    env: {
      TABLE_NAME: "MockTable",
      WEBHOOK_SECRET_NAME: "MockSecretName",
    },
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
    },
  },
});
