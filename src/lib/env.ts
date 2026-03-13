import { z } from "zod";

const serverEnvSchema = z.object({
  APP_BASE_URL: z.string().min(1).default("http://localhost:3000"),
  OPENAI_API_KEY: z.string().min(1).optional(),
  OPENAI_MODEL: z.string().min(1).default("gpt-4.1-mini"),
  REDIS_URL: z.string().min(1).default("redis://localhost:6379"),
  SLACK_BOT_TOKEN: z.string().min(1).optional(),
  SLACK_BOT_USER_NAME: z.string().min(1).default("triage-bot"),
  SLACK_SIGNING_SECRET: z.string().min(1).optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cachedEnv: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cachedEnv) {
    return cachedEnv;
  }

  cachedEnv = serverEnvSchema.parse({
    APP_BASE_URL: emptyToUndefined(process.env.APP_BASE_URL),
    OPENAI_API_KEY: emptyToUndefined(process.env.OPENAI_API_KEY),
    OPENAI_MODEL: emptyToUndefined(process.env.OPENAI_MODEL),
    REDIS_URL: emptyToUndefined(process.env.REDIS_URL),
    SLACK_BOT_TOKEN: emptyToUndefined(process.env.SLACK_BOT_TOKEN),
    SLACK_BOT_USER_NAME: emptyToUndefined(process.env.SLACK_BOT_USER_NAME),
    SLACK_SIGNING_SECRET: emptyToUndefined(process.env.SLACK_SIGNING_SECRET),
  });

  return cachedEnv;
}

export function isSlackConfigured(env = getServerEnv()): boolean {
  return Boolean(env.SLACK_BOT_TOKEN && env.SLACK_SIGNING_SECRET);
}

function emptyToUndefined(value: string | undefined): string | undefined {
  if (value == null) {
    return undefined;
  }

  return value.trim() === "" ? undefined : value;
}
