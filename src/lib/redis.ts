import { createRedisState, type RedisStateAdapter } from "@chat-adapter/state-redis";

import { EventIdempotencyStore } from "@/triage/event-idempotency";
import { ThreadLeaseManager } from "@/triage/thread-lease";

import { getServerEnv } from "./env";
import { chatLogger } from "./logger";

let redisState: RedisStateAdapter | null = null;
let redisConnectPromise: Promise<void> | null = null;
let eventIdempotency: EventIdempotencyStore | null = null;
let threadLeases: ThreadLeaseManager | null = null;

export async function getRedisStateAdapter(): Promise<RedisStateAdapter> {
  if (redisState) {
    await redisConnectPromise;
    return redisState;
  }

  const env = getServerEnv();
  redisState = createRedisState({
    keyPrefix: "slackbot-triage",
    logger: chatLogger,
    url: env.REDIS_URL,
  });

  redisConnectPromise = redisState.connect();
  await redisConnectPromise;

  return redisState;
}

export async function getEventIdempotencyStore(): Promise<EventIdempotencyStore> {
  if (eventIdempotency) {
    return eventIdempotency;
  }

  eventIdempotency = new EventIdempotencyStore(await getRedisStateAdapter(), {
    keyPrefix: "triage:event",
    ttlMs: 10 * 60 * 1000,
  });

  return eventIdempotency;
}

export async function getThreadLeaseManager(): Promise<ThreadLeaseManager> {
  if (threadLeases) {
    return threadLeases;
  }

  threadLeases = new ThreadLeaseManager(await getRedisStateAdapter(), {
    keyPrefix: "triage:lease",
    ttlMs: 15 * 1000,
  });

  return threadLeases;
}
