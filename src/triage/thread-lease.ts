import type { Lock, StateAdapter } from "chat";

export interface ThreadLeaseManagerOptions {
  keyPrefix?: string;
  ttlMs?: number;
}

const DEFAULT_LEASE_TTL_MS = 15 * 1000;
const DEFAULT_KEY_PREFIX = "triage:lease";

export class ThreadLeaseManager {
  private readonly keyPrefix: string;
  private readonly ttlMs: number;

  constructor(
    private readonly state: StateAdapter,
    options: ThreadLeaseManagerOptions = {},
  ) {
    this.keyPrefix = options.keyPrefix ?? DEFAULT_KEY_PREFIX;
    this.ttlMs = options.ttlMs ?? DEFAULT_LEASE_TTL_MS;
  }

  async acquire(threadId: string): Promise<Lock | null> {
    return this.state.acquireLock(this.key(threadId), this.ttlMs);
  }

  async extend(lock: Lock): Promise<boolean> {
    return this.state.extendLock(lock, this.ttlMs);
  }

  async release(lock: Lock): Promise<void> {
    await this.state.releaseLock(lock);
  }

  private key(threadId: string): string {
    return `${this.keyPrefix}:${threadId}`;
  }
}
