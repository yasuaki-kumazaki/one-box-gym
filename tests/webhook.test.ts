import { HTTPFetchError } from "@line/bot-sdk";
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../src/app.js";
import { env } from "../src/config/env.js";

const { replyMessage } = vi.hoisted(() => ({ replyMessage: vi.fn() }));

vi.mock("../src/line/client.js", () => ({
  lineClient: { replyMessage },
}));

function sign(body: string) {
  return createHmac("sha256", env.lineChannelSecret).update(body).digest("base64");
}

function post(body: string, signature?: string) {
  return app.request("/webhook", {
    method: "POST",
    body,
    headers: signature ? { "x-line-signature": signature } : {},
  });
}

const textBody = JSON.stringify({
  destination: "Uxxx",
  events: [
    {
      type: "message",
      replyToken: "reply-token",
      message: { type: "text", id: "1", text: "hello" },
    },
  ],
});

describe("POST /webhook", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("echoes a text message when the signature is valid", async () => {
    const res = await post(textBody, sign(textBody));

    expect(res.status).toBe(200);
    expect(replyMessage).toHaveBeenCalledWith({
      replyToken: "reply-token",
      messages: [{ type: "text", text: "hello" }],
    });
  });

  it("returns 200 for an empty events array (console Verify button)", async () => {
    const body = JSON.stringify({ destination: "Uxxx", events: [] });
    const res = await post(body, sign(body));

    expect(res.status).toBe(200);
  });

  it("rejects a tampered body", async () => {
    const res = await post(textBody.replace("hello", "hacked"), sign(textBody));

    expect(res.status).toBe(401);
    expect(replyMessage).not.toHaveBeenCalled();
  });

  it("rejects a missing signature", async () => {
    const res = await post(textBody);

    expect(res.status).toBe(401);
  });

  it("handles events at the same time, so slow replies do not add up", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const event = (replyToken: string) => ({
      type: "message",
      replyToken,
      message: { type: "text", id: "1", text: "hello" },
    });
    const body = JSON.stringify({ destination: "Uxxx", events: [event("A"), event("B")] });
    replyMessage
      .mockImplementationOnce(() => new Promise(() => {})) // A never finishes
      .mockImplementationOnce(() => new Promise(() => {})); // B never finishes

    // Fake timers: the test controls the clock instead of really waiting for the timeout.
    vi.useFakeTimers();
    try {
      const responsePromise = post(body, sign(body));
      // Both replies start before any time passes, so B is not waiting for A.
      await vi.waitFor(() => expect(replyMessage).toHaveBeenCalledTimes(2));
      await vi.advanceTimersByTimeAsync(1500); // EVENT_TIMEOUT in webhook.ts

      expect((await responsePromise).status).toBe(200);
      expect(consoleError.mock.calls).toEqual([
        ["Failed to handle event", "message", { name: "EventTimeoutError" }],
        ["Failed to handle event", "message", { name: "EventTimeoutError" }],
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  describe("error logging", () => {
    it("does not log the error message, which may contain the token", async () => {
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
      replyMessage.mockRejectedValueOnce(new TypeError('"Bearer fake-token" is invalid'));

      const res = await post(textBody, sign(textBody));

      expect(res.status).toBe(200);
      // Match the exact arguments, so logging any extra field fails the test.
      expect(consoleError.mock.calls).toEqual([
        ["Failed to handle event", "message", { name: "TypeError" }],
      ]);
    });

    it("logs the HTTP status when the LINE API returns an error", async () => {
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
      replyMessage.mockRejectedValueOnce(
        new HTTPFetchError("400 - Bad Request", {
          status: 400,
          statusText: "Bad Request",
          headers: new Headers(),
          body: "secret body",
        }),
      );

      await post(textBody, sign(textBody));

      expect(consoleError.mock.calls).toEqual([
        ["Failed to handle event", "message", { name: "HTTPFetchError", status: 400 }],
      ]);
    });
  });
});
