import type { Message, Thread } from "chat";

import { createTriageAnalyzer } from "@/triage/ai";
import {
  getCommandUsage,
  resolveActionCommand,
  resolveSlashCommand,
  restoreSlackThread,
} from "@/triage/commands";
import { TRIAGE_ACTION_IDS, TRIAGE_SLASH_COMMANDS } from "@/triage/constants";
import { TriageService } from "@/triage/service";
import type { TriageMessage, TriageThreadState } from "@/triage/types";

import { getBot } from "./bot";
import { getServerEnv } from "./env";
import { logger } from "./logger";
import { getEventIdempotencyStore, getThreadLeaseManager } from "./redis";

let handlersRegistered = false;
let triageService: TriageService | null = null;

async function getTriageService(): Promise<TriageService> {
  if (triageService) {
    return triageService;
  }

  const env = getServerEnv();
  triageService = new TriageService({
    analyzer: createTriageAnalyzer({
      apiKey: env.OPENAI_API_KEY,
      logger,
      model: env.OPENAI_MODEL,
    }),
    eventIdempotency: await getEventIdempotencyStore(),
    leases: await getThreadLeaseManager(),
    logger,
  });

  return triageService;
}

export async function registerHandlers() {
  const bot = await getBot();

  if (handlersRegistered) {
    return bot;
  }

  bot.onNewMention(async (thread, message) => {
    await thread.subscribe();
    const service = await getTriageService();
    await service.handleThreadMessage({
      eventId: message.id,
      message: toTriageMessage(message),
      thread: thread as unknown as Thread<TriageThreadState>,
    });
  });

  bot.onSubscribedMessage(async (thread, message) => {
    const service = await getTriageService();
    await service.handleThreadMessage({
      eventId: message.id,
      message: toTriageMessage(message),
      thread: thread as unknown as Thread<TriageThreadState>,
    });
  });

  bot.onAction([TRIAGE_ACTION_IDS.humanReview, TRIAGE_ACTION_IDS.close], async (event) => {
    if (!event.thread) {
      return;
    }

    const command = resolveActionCommand(event.actionId);
    if (!command) {
      return;
    }

    const service = await getTriageService();
    await service.applyControlCommand({
      actor: event.user,
      command,
      thread: event.thread as unknown as Thread<TriageThreadState>,
    });
  });

  bot.onSlashCommand(
    [TRIAGE_SLASH_COMMANDS.status, TRIAGE_SLASH_COMMANDS.handoff, TRIAGE_SLASH_COMMANDS.close],
    async (event) => {
      const command = resolveSlashCommand(event.command);
      if (!command) {
        return;
      }

      const threadId = event.text.trim();
      if (!threadId) {
        await event.channel.post(
          `Usage: ${getCommandUsage(event.command)}. Buttons in the triage card are easier inside a thread.`,
        );
        return;
      }

      const thread = restoreSlackThread(threadId);
      if (!thread) {
        await event.channel.post(`Invalid thread ID. Expected ${getCommandUsage(event.command)}.`);
        return;
      }

      const service = await getTriageService();
      await service.applyControlCommand({
        actor: event.user,
        command,
        thread,
      });
    },
  );

  handlersRegistered = true;
  return bot;
}

function toTriageMessage(message: Message): TriageMessage {
  return {
    author: message.author,
    id: message.id,
    isMention: message.isMention,
    raw: message.raw,
    text: message.text,
    threadId: message.threadId,
  };
}
