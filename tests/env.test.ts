import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("env", () => {
  // env.ts runs its checks on import, so clear the module cache to run them again in each test.
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllEnvs());

  it("rejects a token containing whitespace without revealing it", async () => {
    vi.stubEnv("LINE_CHANNEL_ACCESS_TOKEN", "fake\ntoken");

    const error: unknown = await import("../src/config/env.js").catch((e: unknown) => e);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain("whitespace");
    expect((error as Error).message).not.toContain("fake");
  });

  it("rejects a missing variable", async () => {
    vi.stubEnv("LINE_CHANNEL_SECRET", "");

    await expect(import("../src/config/env.js")).rejects.toThrow("LINE_CHANNEL_SECRET");
  });
});
