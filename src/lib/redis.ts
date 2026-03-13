import { createRedisState, type RedisStateAdapter } from "@chat-adapter/state-redis";
import { ConsoleLogger } from "chat";

import { EventIdempotencyStore } from "@/triage/event-idempotency";
import { ThreadLeaseManager } from "@/triage/thread-lease";

import { getServerEnv } from "./env";

let redisState: RedisStateAdapter | null = null;
let eventIdempotency: EventIdempotencyStore | null = null;
let threadLeases: ThreadLeaseManager | null = null;

export function getRedisStateAdapter(): RedisStateAdapter {
  if (redisState) {
    return redisState;
  }

  const env = getServerEnv();
  redisState = createRedisState({
    keyPrefix: "slackbot-triage",
    logger: new ConsoleLogger("info", "redis"),
    url: env.REDIS_URL,
  });

  redisState.connect();

  return redisState;
}

export function getEventIdempotencyStore(): EventIdempotencyStore {
  if (eventIdempotency) {
    return eventIdempotency;
  }

  eventIdempotency = new EventIdempotencyStore(getRedisStateAdapter(), {
    keyPrefix: "triage:event",
    ttlMs: 10 * 60 * 1000,
  });

  return eventIdempotency;
}

export function getThreadLeaseManager(): ThreadLeaseManager {
  if (threadLeases) {
    return threadLeases;
  }

  threadLeases = new ThreadLeaseManager(getRedisStateAdapter(), {
    keyPrefix: "triage:lease",
    ttlMs: 15 * 1000,
  });

  return threadLeases;
}
