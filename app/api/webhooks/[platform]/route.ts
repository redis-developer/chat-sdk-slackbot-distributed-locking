import { after } from "next/server";

import { registerHandlers } from "@/lib/register-handlers";
import { isSlackConfigured } from "@/lib/env";
import { getEventIdempotencyStore } from "@/lib/redis";
import { handleSlackWebhook } from "@/triage/webhook-gateway";

type RouteContext = {
  params: Promise<{
    platform: string;
  }>;
};

export async function POST(request: Request, context: RouteContext) {
  const { platform } = await context.params;
  if (platform !== "slack") {
    return new Response(`Unknown platform: ${platform}`, { status: 404 });
  }

  if (!isSlackConfigured()) {
    return new Response(
      "Missing Slack credentials. Set SLACK_BOT_TOKEN and SLACK_SIGNING_SECRET.",
      { status: 500 },
    );
  }

  const bot = await registerHandlers();

  return handleSlackWebhook({
    delegate: (webhookRequest) =>
      bot.webhooks.slack(webhookRequest, {
        waitUntil: (task) => after(() => task),
      }),
    eventIdempotency: await getEventIdempotencyStore(),
    request,
  });
}
