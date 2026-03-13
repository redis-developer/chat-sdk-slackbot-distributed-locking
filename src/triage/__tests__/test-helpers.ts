import type { Lock, StateAdapter } from "chat";

export class ManualClock {
  private currentTime: number;

  constructor(initialTime = Date.parse("2026-03-13T00:00:00.000Z")) {
    this.currentTime = initialTime;
  }

  now(): number {
    return this.currentTime;
  }

  tick(milliseconds: number): void {
    this.currentTime += milliseconds;
  }
}

type StoredValue = {
  expiresAt?: number;
  value: unknown;
};

export class MemoryStateAdapter implements StateAdapter {
  private readonly cache = new Map<string, StoredValue>();
  private readonly lists = new Map<string, unknown[]>();
  private readonly locks = new Map<string, Lock>();
  private readonly subscriptions = new Set<string>();

  constructor(private readonly clock = new ManualClock()) {}

  async acquireLock(threadId: string, ttlMs: number): Promise<Lock | null> {
    this.gcLock(threadId);
    if (this.locks.has(threadId)) {
      return null;
    }

    const lock = {
      expiresAt: this.clock.now() + ttlMs,
      threadId,
      token: `${threadId}:${this.clock.now()}`,
    };
    this.locks.set(threadId, lock);
    return lock;
  }

  async appendToList(
    key: string,
    value: unknown,
    options?: { maxLength?: number; ttlMs?: number },
  ): Promise<void> {
    const nextList = [...(this.lists.get(key) ?? []), value];
    const trimmedList =
      options?.maxLength == null
        ? nextList
        : nextList.slice(-1 * options.maxLength);
    this.lists.set(key, trimmedList);

    if (options?.ttlMs != null) {
      this.cache.set(key, {
        expiresAt: this.clock.now() + options.ttlMs,
        value: trimmedList,
      });
    }
  }

  async connect(): Promise<void> {}

  async delete(key: string): Promise<void> {
    this.cache.delete(key);
    this.lists.delete(key);
  }

  async disconnect(): Promise<void> {}

  async extendLock(lock: Lock, ttlMs: number): Promise<boolean> {
    this.gcLock(lock.threadId);
    const existingLock = this.locks.get(lock.threadId);
    if (!existingLock || existingLock.token !== lock.token) {
      return false;
    }

    this.locks.set(lock.threadId, {
      ...existingLock,
      expiresAt: this.clock.now() + ttlMs,
    });
    return true;
  }

  async forceReleaseLock(threadId: string): Promise<void> {
    this.locks.delete(threadId);
  }

  async get<T = unknown>(key: string): Promise<T | null> {
    const value = this.cache.get(key);
    if (!value) {
      return null;
    }

    if (value.expiresAt != null && value.expiresAt <= this.clock.now()) {
      this.cache.delete(key);
      return null;
    }

    return value.value as T;
  }

  async getList<T = unknown>(key: string): Promise<T[]> {
    const list = this.lists.get(key) ?? [];
    return list as T[];
  }

  async isSubscribed(threadId: string): Promise<boolean> {
    return this.subscriptions.has(threadId);
  }

  async releaseLock(lock: Lock): Promise<void> {
    const existingLock = this.locks.get(lock.threadId);
    if (!existingLock || existingLock.token !== lock.token) {
      return;
    }

    this.locks.delete(lock.threadId);
  }

  async set<T = unknown>(key: string, value: T, ttlMs?: number): Promise<void> {
    this.cache.set(key, {
      expiresAt: ttlMs == null ? undefined : this.clock.now() + ttlMs,
      value,
    });
  }

  async setIfNotExists(
    key: string,
    value: unknown,
    ttlMs?: number,
  ): Promise<boolean> {
    const existingValue = await this.get(key);
    if (existingValue != null) {
      return false;
    }

    await this.set(key, value, ttlMs);
    return true;
  }

  async subscribe(threadId: string): Promise<void> {
    this.subscriptions.add(threadId);
  }

  async unsubscribe(threadId: string): Promise<void> {
    this.subscriptions.delete(threadId);
  }

  protected gcLock(threadId: string): void {
    const existingLock = this.locks.get(threadId);
    if (existingLock && existingLock.expiresAt <= this.clock.now()) {
      this.locks.delete(threadId);
    }
  }
}

export class ThrowingStateAdapter extends MemoryStateAdapter {
  constructor(
    private readonly failingMethod:
      | "acquireLock"
      | "get"
      | "set"
      | "setIfNotExists",
    clock?: ManualClock,
  ) {
    super(clock);
  }

  override async acquireLock(threadId: string, ttlMs: number): Promise<Lock | null> {
    if (this.failingMethod === "acquireLock") {
      throw new Error("Redis is unavailable");
    }

    return super.acquireLock(threadId, ttlMs);
  }

  override async get<T = unknown>(key: string): Promise<T | null> {
    if (this.failingMethod === "get") {
      throw new Error("Redis is unavailable");
    }

    return super.get<T>(key);
  }

  override async set<T = unknown>(key: string, value: T, ttlMs?: number): Promise<void> {
    if (this.failingMethod === "set") {
      throw new Error("Redis is unavailable");
    }

    await super.set(key, value, ttlMs);
  }

  override async setIfNotExists(
    key: string,
    value: unknown,
    ttlMs?: number,
  ): Promise<boolean> {
    if (this.failingMethod === "setIfNotExists") {
      throw new Error("Redis is unavailable");
    }

    return super.setIfNotExists(key, value, ttlMs);
  }
}

export type FakeAuthor = {
  fullName: string;
  isBot: boolean;
  isMe: boolean;
  userId: string;
  userName: string;
};

export type FakeMessage = {
  author: FakeAuthor;
  id: string;
  isMention?: boolean;
  raw?: unknown;
  text: string;
  threadId: string;
};

export type FakeThreadState = Record<string, unknown>;

export type FakeThread<TState extends FakeThreadState = FakeThreadState> = {
  channelId: string;
  id: string;
  postedMessages: unknown[];
  state: Promise<TState | null>;
  subscribeCalls: number;
  unsubscribeCalls: number;
  post(message: unknown): Promise<{ id: string }>;
  setState(
    nextState: Partial<TState>,
    options?: { replace?: boolean },
  ): Promise<void>;
  subscribe(): Promise<void>;
  unsubscribe(): Promise<void>;
};

export function createFakeAuthor(
  overrides: Partial<FakeAuthor> = {},
): FakeAuthor {
  return {
    fullName: "Avery Support",
    isBot: false,
    isMe: false,
    userId: "U123",
    userName: "avery",
    ...overrides,
  };
}

export function createFakeMessage(
  overrides: Partial<FakeMessage> = {},
): FakeMessage {
  return {
    author: createFakeAuthor(),
    id: "msg-1",
    raw: { ts: "1710000000.000100" },
    text: "@triage-bot billing access failed after invoice update",
    threadId: "slack:C123:1710000000.000100",
    ...overrides,
  };
}

export function createFakeThread<TState extends FakeThreadState = FakeThreadState>(
  initialState: TState | null = null,
): FakeThread<TState> {
  let threadState = initialState;
  const postedMessages: unknown[] = [];
  const thread: FakeThread<TState> = {
    channelId: "C123",
    id: "slack:C123:1710000000.000100",
    postedMessages,
    post: async (message: unknown) => {
      postedMessages.push(message);
      return { id: `sent-${postedMessages.length}` };
    },
    setState: async (
      nextState: Partial<TState>,
      options?: { replace?: boolean },
    ) => {
      if (options?.replace || threadState == null) {
        threadState = nextState as TState;
        return;
      }

      threadState = {
        ...threadState,
        ...nextState,
      };
    },
    get state() {
      return Promise.resolve(threadState);
    },
    subscribe: async () => {
      thread.subscribeCalls += 1;
    },
    subscribeCalls: 0,
    unsubscribe: async () => {
      thread.unsubscribeCalls += 1;
    },
    unsubscribeCalls: 0,
  };

  return thread;
}

export type FakeTriageDecision = {
  category: "access" | "billing" | "bug" | "question";
  labels: string[];
  nextAction: string;
  priority: "high" | "medium" | "low";
  summary: string;
};

export function createFakeDecision(
  overrides: Partial<FakeTriageDecision> = {},
): FakeTriageDecision {
  return {
    category: "billing",
    labels: ["customer-impact", "needs-owner"],
    nextAction: "Assign billing ops to verify the last invoice change.",
    priority: "high",
    summary: "Invoice update appears to have blocked access to a paid feature.",
    ...overrides,
  };
}
