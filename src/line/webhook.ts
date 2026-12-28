import type { webhook } from "@line/bot-sdk";
import { HTTPFetchError, validateSignature } from "@line/bot-sdk";
import type { Context } from "hono";
import { env } from "../config/env.js";
import { lineClient } from "./client.js";

const EVENT_TIMEOUT = 1500;

class EventTimeoutError extends Error {
  override name = "EventTimeoutError";
}

function describeError(error: unknown) {
  if (error instanceof HTTPFetchError) {
    return { name: error.name, status: error.status };
  }
  return { name: error instanceof Error ? error.name : "UnknownError" };
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new EventTimeoutError(`Timed out after ${ms} ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export async function handleWebhook(c: Context) {
  const body = await c.req.text();
  const signature = c.req.header("x-line-signature");

  if (!signature || !validateSignature(body, env.lineChannelSecret, signature)) {
    return c.text("Invalid signature", 401);
  }

  const { events } = JSON.parse(body) as webhook.CallbackRequest;

  const results = await Promise.allSettled(
    events.map((event) => withTimeout(handleEvent(event), EVENT_TIMEOUT)),
  );

  results.forEach((result, i) => {
    if (result.status === "rejected") {
      console.error("Failed to handle event", events[i]?.type, describeError(result.reason));
    }
  });

  return c.text("OK", 200);
}

async function handleEvent(event: webhook.Event) {
  if (event.type !== "message" || event.message.type !== "text" || !event.replyToken) {
    return;
  }
  await lineClient.replyMessage({
    replyToken: event.replyToken,
    messages: [
      {
        type: "text",
        text: event.message.text,
      },
    ],
  });
}
