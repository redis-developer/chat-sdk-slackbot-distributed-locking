import type { Lock } from "chat";

export type TriageCategory = "access" | "billing" | "bug" | "question";
export type TriagePriority = "high" | "medium" | "low";
export type TriageStatus =
  | "new"
  | "triaged"
  | "assigned"
  | "human-review"
  | "closed";

export interface TriageDecision {
  category: TriageCategory;
  labels: string[];
  nextAction: string;
  priority: TriagePriority;
  summary: string;
}

export interface TriageThreadState {
  assignee?: string;
  caseId: string;
  category: TriageCategory;
  labels: string[];
  lastMessageId?: string;
  nextAction: string;
  priority: TriagePriority;
  status: TriageStatus;
  summary: string;
  updatedAt: string;
}

export interface TriageActor {
  fullName: string;
  userId: string;
  userName: string;
}

export interface TriageMessage {
  author: TriageActor & {
    isBot: boolean | "unknown";
    isMe: boolean;
  };
  id: string;
  isMention?: boolean;
  raw?: unknown;
  text: string;
  threadId: string;
}

export interface TriageThread {
  channelId: string;
  id: string;
  readonly state: Promise<TriageThreadState | null>;
  post(message: unknown): Promise<{ id: string }>;
  setState(
    nextState: Partial<TriageThreadState>,
    options?: { replace?: boolean },
  ): Promise<void>;
  subscribe(): Promise<void>;
  unsubscribe(): Promise<void>;
}

export interface TriageAnalyzer {
  analyze(input: {
    currentState: TriageThreadState | null;
    message: TriageMessage;
  }): Promise<TriageDecision>;
}

export interface EventIdempotency {
  claim(eventId: string): Promise<boolean>;
}

export interface ThreadLeaseManagerLike {
  acquire(threadId: string): Promise<Lock | null>;
  extend(lock: Lock): Promise<boolean>;
  release(lock: Lock): Promise<void>;
}

export interface ProcessThreadMessageInput {
  eventId: string;
  message: TriageMessage;
  thread: TriageThread;
}

export interface ApplyControlCommandInput {
  actor: TriageActor;
  command: "close" | "human-review" | "status";
  thread: TriageThread;
}
