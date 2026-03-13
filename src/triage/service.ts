import type { Lock } from "chat";
import type { Logger } from "pino";

import type {
  ApplyControlCommandInput,
  EventIdempotency,
  ProcessThreadMessageInput,
  TriageAnalyzer,
  TriageDecision,
  TriageThreadState,
  ThreadLeaseManagerLike,
} from "./types";
import { renderTriageReply } from "./reply-card";

export interface TriageServiceOptions {
  analyzer: TriageAnalyzer;
  eventIdempotency: EventIdempotency;
  leases: ThreadLeaseManagerLike;
  logger: Logger;
  now?: () => string;
}

export type HandleThreadMessageResult =
  | { reason: "duplicate-event"; status: "duplicate" }
  | { reason: "closed" | "human-review" | "lock-conflict"; status: "skipped" }
  | { reason: "coordination-unavailable"; status: "blocked" }
  | { state: TriageThreadState; status: "processed" };

export type ApplyControlCommandResult =
  | { reason: "coordination-unavailable" | "lock-conflict"; status: "blocked" }
  | { state: TriageThreadState; status: "processed" };

export class TriageService {
  private readonly log: Logger;
  private readonly now: () => string;

  constructor(private readonly options: TriageServiceOptions) {
    this.log = options.logger;
    this.now = options.now ?? (() => new Date().toISOString());
  }

  async handleThreadMessage(input: ProcessThreadMessageInput): Promise<HandleThreadMessageResult> {
    let lease: Lock | null = null;

    try {
      const wasClaimed = await this.options.eventIdempotency.claim(input.eventId);
      if (!wasClaimed) {
        return {
          reason: "duplicate-event",
          status: "duplicate",
        };
      }

      lease = await this.options.leases.acquire(input.thread.id);
      if (!lease) {
        return {
          reason: "lock-conflict",
          status: "skipped",
        };
      }

      const currentState = await input.thread.state;
      if (currentState?.status === "human-review") {
        return {
          reason: "human-review",
          status: "skipped",
        };
      }

      if (currentState?.status === "closed") {
        return {
          reason: "closed",
          status: "skipped",
        };
      }

      const decision = await this.options.analyzer.analyze({
        currentState,
        message: input.message,
      });
      const nextState = mergeThreadState({
        currentState,
        decision,
        messageId: input.message.id,
        now: this.now(),
      });

      await input.thread.setState(nextState, { replace: true });
      await input.thread.post(renderTriageReply(nextState, currentState != null));

      return {
        state: nextState,
        status: "processed",
      };
    } catch (error) {
      this.log.warn(
        { error, eventId: input.eventId, threadId: input.thread.id },
        "handleThreadMessage failed",
      );
      return {
        reason: "coordination-unavailable",
        status: "blocked",
      };
    } finally {
      if (lease) {
        await this.options.leases.release(lease).catch((error) => {
          this.log.warn({ error, threadId: input.thread.id }, "lease release failed");
        });
      }
    }
  }

  async applyControlCommand(input: ApplyControlCommandInput): Promise<ApplyControlCommandResult> {
    let lease: Lock | null = null;

    try {
      lease = await this.options.leases.acquire(input.thread.id);
      if (!lease) {
        return {
          reason: "lock-conflict",
          status: "blocked",
        };
      }

      const currentState = await input.thread.state;
      const nextState = updateStateForCommand({
        actorName: input.actor.fullName,
        command: input.command,
        currentState,
        now: this.now(),
        threadId: input.thread.id,
      });

      await input.thread.setState(nextState, { replace: true });

      switch (input.command) {
        case "human-review":
          await input.thread.post(
            `Human handoff: ${input.actor.fullName} now owns ${nextState.caseId}.`,
          );
          break;
        case "close":
          await input.thread.post(`Triage closed by ${input.actor.fullName}.`);
          await input.thread.unsubscribe();
          break;
        case "status":
          await input.thread.post(
            `Status for ${nextState.caseId}: ${nextState.status} (${nextState.priority}).`,
          );
          break;
        default:
          assertUnreachable(input.command);
      }

      return {
        state: nextState,
        status: "processed",
      };
    } catch (error) {
      this.log.warn(
        { command: input.command, error, threadId: input.thread.id },
        "applyControlCommand failed",
      );
      return {
        reason: "coordination-unavailable",
        status: "blocked",
      };
    } finally {
      if (lease) {
        await this.options.leases.release(lease).catch((error) => {
          this.log.warn({ error, threadId: input.thread.id }, "lease release failed");
        });
      }
    }
  }
}

function mergeThreadState(input: {
  currentState: TriageThreadState | null;
  decision: TriageDecision;
  messageId: string;
  now: string;
}): TriageThreadState {
  const labels = new Set([...(input.currentState?.labels ?? []), ...input.decision.labels]);

  return {
    assignee: input.currentState?.assignee,
    caseId: input.currentState?.caseId ?? `case-${crypto.randomUUID().slice(0, 8)}`,
    category: input.decision.category,
    labels: [...labels],
    lastMessageId: input.messageId,
    nextAction: input.decision.nextAction,
    priority: input.decision.priority,
    status: "triaged",
    summary: input.decision.summary,
    updatedAt: input.now,
  };
}

function updateStateForCommand(input: {
  actorName: string;
  command: ApplyControlCommandInput["command"];
  currentState: TriageThreadState | null;
  now: string;
  threadId: string;
}): TriageThreadState {
  const baseState = input.currentState ?? {
    caseId: `case-${input.threadId.split(":").at(-1) ?? "new"}`,
    category: "question" as const,
    labels: [],
    nextAction: "Review the thread and decide the next owner.",
    priority: "medium" as const,
    status: "new" as const,
    summary: "No triage summary has been created yet.",
    updatedAt: input.now,
  };

  switch (input.command) {
    case "human-review":
      return {
        ...baseState,
        assignee: input.actorName,
        status: "human-review",
        updatedAt: input.now,
      };
    case "close":
      return {
        ...baseState,
        status: "closed",
        updatedAt: input.now,
      };
    case "status":
      return {
        ...baseState,
        updatedAt: input.now,
      };
    default:
      return assertUnreachable(input.command);
  }
}

function assertUnreachable(value: never): never {
  throw new Error(`Unhandled command: ${String(value)}`);
}
