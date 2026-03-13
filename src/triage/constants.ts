export const TRIAGE_ACTION_IDS = {
  close: "triage:close",
  humanReview: "triage:human-review",
} as const;

export const TRIAGE_SLASH_COMMANDS = {
  close: "/triage-close",
  release: "/triage-release",
  status: "/triage-status",
} as const;

export const TRIAGE_CATEGORIES = [
  "access",
  "billing",
  "bug",
  "question",
] as const;

export const TRIAGE_PRIORITIES = ["high", "medium", "low"] as const;
