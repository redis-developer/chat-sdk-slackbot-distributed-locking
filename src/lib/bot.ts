import { createSlackAdapter } from "@chat-adapter/slack";
import { Chat } from "chat";

import type { TriageThreadState } from "@/triage/types";

import { getServerEnv } from "./env";
import { chatLogger } from "./logger";
import { getRedisStateAdapter } from "./redis";

let bot: Chat<{ slack: ReturnType<typeof createSlackAdapter> }, TriageThreadState> | null = null;

export async function getBot() {
  if (bot) {
    return bot;
  }

  const env = getServerEnv();
  const adapters = {
    slack: createSlackAdapter({
      botToken: env.SLACK_BOT_TOKEN,
      signingSecret: env.SLACK_SIGNING_SECRET,
      userName: env.SLACK_BOT_USER_NAME,
    }),
  };

  bot = new Chat<typeof adapters, TriageThreadState>({
    adapters,
    dedupeTtlMs: 10 * 60 * 1000,
    logger: chatLogger,
    messageHistory: {
      maxMessages: 50,
      ttlMs: 7 * 24 * 60 * 60 * 1000,
    },
    onLockConflict: "drop",
    state: await getRedisStateAdapter(),
    userName: env.SLACK_BOT_USER_NAME,
  }).registerSingleton();

  return bot;
}
