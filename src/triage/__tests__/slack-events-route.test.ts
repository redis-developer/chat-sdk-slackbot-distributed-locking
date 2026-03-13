import { describe, expect, it, vi } from "vitest";

import { EventIdempotencyStore } from "../event-idempotency";
import { handleSlackWebhook } from "../webhook-gateway";
import { MemoryStateAdapter } from "./test-helpers";

describe("handleSlackWebhook", () => {
  it("suppresses duplicate Slack event deliveries before the bot runs", async () => {
    const eventIdempotency = new EventIdempotencyStore(new MemoryStateAdapter());
    const delegate = vi.fn(async () => new Response("ok", { status: 200 }));

    const firstResponse = await handleSlackWebhook({
      delegate,
      eventIdempotency,
      request: new Request("https://example.com/api/webhooks/slack", {
        body: JSON.stringify({
          event: { text: "billing help" },
          event_id: "Ev-123",
          type: "event_callback",
        }),
        headers: {
          "content-type": "application/json",
        },
        method: "POST",
      }),
    });

    const secondResponse = await handleSlackWebhook({
      delegate,
      eventIdempotency,
      request: new Request("https://example.com/api/webhooks/slack", {
        body: JSON.stringify({
          event: { text: "billing help" },
          event_id: "Ev-123",
          type: "event_callback",
        }),
        headers: {
          "content-type": "application/json",
        },
        method: "POST",
      }),
    });

    expect(firstResponse.status).toBe(200);
    expect(secondResponse.status).toBe(200);
    expect(delegate).toHaveBeenCalledTimes(1);
  });

  it("returns 503 when Redis-backed dedupe cannot be checked", async () => {
    const delegate = vi.fn(async () => new Response("ok", { status: 200 }));

    const response = await handleSlackWebhook({
      delegate,
      eventIdempotency: {
        claim: async () => {
          throw new Error("Redis is unavailable");
        },
      },
      request: new Request("https://example.com/api/webhooks/slack", {
        body: JSON.stringify({
          event: { text: "billing help" },
          event_id: "Ev-500",
          type: "event_callback",
        }),
        headers: {
          "content-type": "application/json",
        },
        method: "POST",
      }),
    });

    expect(response.status).toBe(503);
    expect(delegate).not.toHaveBeenCalled();
  });

  it("passes slash command payloads straight through", async () => {
    const delegate = vi.fn(async () => new Response("ok", { status: 200 }));

    const response = await handleSlackWebhook({
      delegate,
      eventIdempotency: {
        claim: async () => true,
      },
      request: new Request("https://example.com/api/webhooks/slack", {
        body: "command=%2Ftriage-status&text=slack%3AC123%3A1710",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
        },
        method: "POST",
      }),
    });

    expect(response.status).toBe(200);
    expect(delegate).toHaveBeenCalledTimes(1);
  });
});
