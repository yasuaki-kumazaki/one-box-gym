import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    env: {
      LINE_CHANNEL_SECRET: "test-secret",
      LINE_CHANNEL_ACCESS_TOKEN: "test-token",
    },
  },
});
