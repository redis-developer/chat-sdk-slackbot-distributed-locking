import { describe, expect, it } from "vitest";

import { ThreadLeaseManager } from "../thread-lease";
import { ManualClock, MemoryStateAdapter, ThrowingStateAdapter } from "./test-helpers";

describe("ThreadLeaseManager", () => {
  it("allows a new worker to take over after lease expiry", async () => {
    const clock = new ManualClock();
    const leases = new ThreadLeaseManager(new MemoryStateAdapter(clock), {
      ttlMs: 5_000,
    });

    const firstLease = await leases.acquire("slack:C123:thread-1");
    expect(firstLease).not.toBeNull();

    await expect(leases.acquire("slack:C123:thread-1")).resolves.toBeNull();

    clock.tick(5_001);

    const secondLease = await leases.acquire("slack:C123:thread-1");
    expect(secondLease).not.toBeNull();
    expect(secondLease?.token).not.toBe(firstLease?.token);
  });

  it("fails closed when Redis coordination is unavailable", async () => {
    const leases = new ThreadLeaseManager(
      new ThrowingStateAdapter("acquireLock"),
      { ttlMs: 5_000 },
    );

    await expect(leases.acquire("slack:C123:thread-1")).rejects.toThrow(
      "Redis is unavailable",
    );
  });
});
