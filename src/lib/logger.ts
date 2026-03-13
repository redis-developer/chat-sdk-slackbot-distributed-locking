import type { Logger as ChatLogger } from "chat";
import pino from "pino";

export const logger = pino({ name: "slackbot-triage" });

function toChatLogger(pinoLogger: pino.Logger): ChatLogger {
  return {
    child: (prefix: string) => toChatLogger(pinoLogger.child({ module: prefix })),
    debug: (msg: string, ...args: unknown[]) => pinoLogger.debug({ args }, msg),
    error: (msg: string, ...args: unknown[]) => pinoLogger.error({ args }, msg),
    info: (msg: string, ...args: unknown[]) => pinoLogger.info({ args }, msg),
    warn: (msg: string, ...args: unknown[]) => pinoLogger.warn({ args }, msg),
  };
}

export const chatLogger: ChatLogger = toChatLogger(logger);
