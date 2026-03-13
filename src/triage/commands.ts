import { ThreadImpl } from "chat";

import { TRIAGE_ACTION_IDS, TRIAGE_SLASH_COMMANDS } from "./constants";
import type { ApplyControlCommandInput, TriageThreadState } from "./types";

export function resolveActionCommand(actionId: string): ApplyControlCommandInput["command"] | null {
  switch (actionId) {
    case TRIAGE_ACTION_IDS.humanReview:
      return "human-review";
    case TRIAGE_ACTION_IDS.close:
      return "close";
    default:
      return null;
  }
}

export function resolveSlashCommand(command: string): ApplyControlCommandInput["command"] | null {
  switch (command) {
    case TRIAGE_SLASH_COMMANDS.handoff:
      return "human-review";
    case TRIAGE_SLASH_COMMANDS.close:
      return "close";
    case TRIAGE_SLASH_COMMANDS.status:
      return "status";
    default:
      return null;
  }
}

export function restoreSlackThread(threadId: string): ThreadImpl<TriageThreadState> | null {
  const parsed = parseSlackThreadId(threadId);
  if (!parsed) {
    return null;
  }

  return ThreadImpl.fromJSON<TriageThreadState>({
    _type: "chat:Thread",
    adapterName: "slack",
    channelId: parsed.channelId,
    id: threadId,
    isDM: /^D/.test(parsed.channelId),
  });
}

export function getCommandUsage(command: string): string {
  return `${command} slack:C123:1710000000.000100`;
}

function parseSlackThreadId(threadId: string): { channelId: string } | null {
  const [platform, channelId, ...rest] = threadId.split(":");
  if (platform !== "slack" || !channelId || rest.length === 0) {
    return null;
  }

  return { channelId };
}
