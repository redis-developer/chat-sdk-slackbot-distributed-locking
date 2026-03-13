import { describe, expect, it } from "vitest";

import { EventIdempotencyStore } from "../event-idempotency";
import { ThreadLeaseManager } from "../thread-lease";
import { TriageService } from "../service";
import {
  createFakeDecision,
  createFakeMessage,
  createFakeThread,
  createFakeAuthor,
  MemoryStateAdapter,
  ThrowingStateAdapter,
} from "./test-helpers";

describe("TriageService", () => {
  it("posts exactly one triage reply for a new support thread", async () => {
    const service = new TriageService({
      analyzer: {
        analyze: async () => createFakeDecision(),
      },
      eventIdempotency: new EventIdempotencyStore(new MemoryStateAdapter()),
      leases: new ThreadLeaseManager(new MemoryStateAdapter(), { ttlMs: 5_000 }),
      now: () => "2026-03-13T00:00:00.000Z",
    });
    const thread = createFakeThread();
    const message = createFakeMessage({
      id: "msg-1",
      text: "@triage-bot billing broke access for three users after renewal",
    });

    const result = await service.handleThreadMessage({
      eventId: "Ev-1",
      message,
      // @ts-ignore
      thread,
    });

    expect(result.status).toBe("processed");
    expect(thread.postedMessages).toHaveLength(1);

    await expect(thread.state).resolves.toMatchObject({
      caseId: expect.any(String),
      category: "billing",
      priority: "high",
      status: "triaged",
      summary: "Invoice update appears to have blocked access to a paid feature.",
    });
  });

  it("updates the existing case instead of creating a new one on follow-up", async () => {
    const service = new TriageService({
      analyzer: {
        analyze: async () =>
          createFakeDecision({
            category: "bug",
            nextAction: "Escalate to the product reliability team.",
            priority: "high",
            summary: "The issue looks broader than billing and may be a product bug.",
          }),
      },
      eventIdempotency: new EventIdempotencyStore(new MemoryStateAdapter()),
      leases: new ThreadLeaseManager(new MemoryStateAdapter(), { ttlMs: 5_000 }),
      now: () => "2026-03-13T00:05:00.000Z",
    });
    const thread = createFakeThread({
      caseId: "case-42",
      category: "billing",
      labels: ["customer-impact"],
      priority: "medium",
      status: "triaged",
      summary: "Initial triage summary.",
      updatedAt: "2026-03-13T00:00:00.000Z",
    });

    await service.handleThreadMessage({
      eventId: "Ev-2",
      message: createFakeMessage({
        id: "msg-2",
        text: "More users are affected and the app is returning 500s.",
      }),
      // @ts-ignore
      thread,
    });

    await expect(thread.state).resolves.toMatchObject({
      caseId: "case-42",
      category: "bug",
      priority: "high",
      status: "triaged",
      updatedAt: "2026-03-13T00:05:00.000Z",
    });
    expect(thread.postedMessages).toHaveLength(1);
  });

  it("stops automated triage after a human takes over", async () => {
    const service = new TriageService({
      analyzer: {
        analyze: async () => createFakeDecision(),
      },
      eventIdempotency: new EventIdempotencyStore(new MemoryStateAdapter()),
      leases: new ThreadLeaseManager(new MemoryStateAdapter(), { ttlMs: 5_000 }),
      now: () => "2026-03-13T00:10:00.000Z",
    });
    const thread = createFakeThread({
      assignee: "Jordan Human",
      category: "billing",
      labels: ["customer-impact"],
      priority: "high",
      status: "human-review",
      summary: "A human has taken over.",
      updatedAt: "2026-03-13T00:09:00.000Z",
    });

    const result = await service.handleThreadMessage({
      eventId: "Ev-3",
      message: createFakeMessage({
        id: "msg-3",
        text: "Any update on the escalation?",
      }),
      // @ts-ignore
      thread,
    });

    expect(result).toMatchObject({
      reason: "human-review",
      status: "skipped",
    });
    expect(thread.postedMessages).toHaveLength(0);
  });

  it("fails closed instead of posting when Redis coordination is unavailable", async () => {
    const service = new TriageService({
      analyzer: {
        analyze: async () => createFakeDecision(),
      },
      eventIdempotency: new EventIdempotencyStore(
        new ThrowingStateAdapter("setIfNotExists"),
      ),
      leases: new ThreadLeaseManager(new MemoryStateAdapter(), { ttlMs: 5_000 }),
      now: () => "2026-03-13T00:15:00.000Z",
    });
    const thread = createFakeThread();

    const result = await service.handleThreadMessage({
      eventId: "Ev-4",
      message: createFakeMessage({
        id: "msg-4",
        text: "Access issue after plan upgrade",
      }),
      // @ts-ignore
      thread,
    });

    expect(result).toMatchObject({
      reason: "coordination-unavailable",
      status: "blocked",
    });
    expect(thread.postedMessages).toHaveLength(0);
  });

  it("moves a thread into human review and then closes it", async () => {
    const service = new TriageService({
      analyzer: {
        analyze: async () => createFakeDecision(),
      },
      eventIdempotency: new EventIdempotencyStore(new MemoryStateAdapter()),
      leases: new ThreadLeaseManager(new MemoryStateAdapter(), { ttlMs: 5_000 }),
      now: () => "2026-03-13T00:20:00.000Z",
    });
    const thread = createFakeThread({
      caseId: "case-99",
      category: "question",
      labels: ["needs-owner"],
      priority: "medium",
      status: "triaged",
      summary: "Initial triage summary.",
      updatedAt: "2026-03-13T00:19:00.000Z",
    });
    const actor = createFakeAuthor({
      fullName: "Jordan Human",
      userId: "U777",
      userName: "jordan",
    });

    await service.applyControlCommand({
      actor,
      command: "human-review",
      // @ts-ignore
      thread,
    });

    await expect(thread.state).resolves.toMatchObject({
      assignee: "Jordan Human",
      status: "human-review",
    });

    await service.applyControlCommand({
      actor,
      command: "close",
      // @ts-ignore
      thread,
    });

    await expect(thread.state).resolves.toMatchObject({
      status: "closed",
    });
    expect(thread.unsubscribeCalls).toBe(1);
  });
});
