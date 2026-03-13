import { describe, expect, it } from "vitest";

import { EventIdempotencyStore } from "../event-idempotency";
import { MemoryStateAdapter } from "./test-helpers";

describe("EventIdempotencyStore", () => {
  it("claims a Slack event only once", async () => {
    const store = new EventIdempotencyStore(new MemoryStateAdapter(), {
      ttlMs: 60_000,
    });

    await expect(store.claim("Ev123")).resolves.toBe(true);
    await expect(store.claim("Ev123")).resolves.toBe(false);
  });
});
