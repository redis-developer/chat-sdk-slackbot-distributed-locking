import type { EventIdempotency } from "./types";

export interface HandleSlackWebhookOptions {
  delegate(request: Request): Promise<Response>;
  eventIdempotency: EventIdempotency;
  request: Request;
}

export async function handleSlackWebhook(
  options: HandleSlackWebhookOptions,
): Promise<Response> {
  const contentType = options.request.headers.get("content-type") ?? "";
  const bodyText = await options.request.text();

  if (!contentType.includes("application/json")) {
    return options.delegate(cloneRequest(options.request, bodyText));
  }

  let payload: { event_id?: string } | null = null;
  try {
    payload = JSON.parse(bodyText) as { event_id?: string };
  } catch {
    return options.delegate(cloneRequest(options.request, bodyText));
  }

  if (!payload?.event_id) {
    return options.delegate(cloneRequest(options.request, bodyText));
  }

  try {
    const wasClaimed = await options.eventIdempotency.claim(payload.event_id);
    if (!wasClaimed) {
      return new Response(null, { status: 200 });
    }
  } catch {
    return new Response("Redis-backed event dedupe is unavailable.", {
      status: 503,
    });
  }

  return options.delegate(cloneRequest(options.request, bodyText));
}

function cloneRequest(request: Request, bodyText: string): Request {
  return new Request(request.url, {
    body: bodyText,
    headers: request.headers,
    method: request.method,
  });
}
