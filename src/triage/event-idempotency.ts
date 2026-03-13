import type { StateAdapter } from "chat";

export interface EventIdempotencyStoreOptions {
  keyPrefix?: string;
  ttlMs?: number;
}

const DEFAULT_EVENT_TTL_MS = 10 * 60 * 1000;
const DEFAULT_KEY_PREFIX = "triage:event";

export class EventIdempotencyStore {
  private readonly keyPrefix: string;
  private readonly ttlMs: number;

  constructor(
    private readonly state: StateAdapter,
    options: EventIdempotencyStoreOptions = {},
  ) {
    this.keyPrefix = options.keyPrefix ?? DEFAULT_KEY_PREFIX;
    this.ttlMs = options.ttlMs ?? DEFAULT_EVENT_TTL_MS;
  }

  async claim(eventId: string): Promise<boolean> {
    return this.state.setIfNotExists(
      this.key(eventId),
      { claimedAt: new Date().toISOString(), eventId },
      this.ttlMs,
    );
  }

  private key(eventId: string): string {
    return `${this.keyPrefix}:${eventId}`;
  }
}
