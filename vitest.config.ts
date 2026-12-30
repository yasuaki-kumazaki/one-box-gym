import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    env: {
      LINE_CHANNEL_SECRET: "test-secret",
      LINE_CHANNEL_ACCESS_TOKEN: "test-token",
      DATABASE_URL: "postgresql://onebox:onebox@localhost:5432/oneboxgym_test",
    },
    fileParallelism: false,
  },
});
