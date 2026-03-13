import OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import type { Logger } from "pino";
import { z } from "zod";

import { TRIAGE_CATEGORIES, TRIAGE_PRIORITIES } from "./constants";
import type { TriageAnalyzer, TriageDecision, TriageMessage, TriageThreadState } from "./types";

const triageDecisionSchema = z.object({
  category: z.enum(TRIAGE_CATEGORIES),
  labels: z.array(z.string().min(1).max(32)).max(5),
  nextAction: z.string().min(8).max(200),
  priority: z.enum(TRIAGE_PRIORITIES),
  summary: z.string().min(12).max(240),
});

const SYSTEM_PROMPT = [
  "You are a Slack support triage bot.",
  "Return concise JSON only.",
  "Summarize the issue, classify it, set priority, and propose the next action.",
  "Categories: access, billing, bug, question.",
  "Priorities: high, medium, low.",
  "Keep labels short and reusable.",
].join(" ");

export interface CreateTriageAnalyzerOptions {
  apiKey?: string;
  logger: Logger;
  model: string;
}

class HeuristicTriageAnalyzer implements TriageAnalyzer {
  async analyze(input: {
    currentState: TriageThreadState | null;
    message: TriageMessage;
  }): Promise<TriageDecision> {
    const text = normalizeText(input.message.text);
    const category = detectCategory(text);
    const priority = detectPriority(text, category);
    const labels = buildLabels(text, category);

    return {
      category,
      labels,
      nextAction: buildNextAction(category, priority),
      priority,
      summary: summarize(text, input.currentState),
    };
  }
}

class OpenAiTriageAnalyzer implements TriageAnalyzer {
  private readonly client: OpenAI;

  constructor(
    apiKey: string,
    private readonly model: string,
    private readonly fallback: TriageAnalyzer,
    private readonly log: Logger,
  ) {
    this.client = new OpenAI({ apiKey });
  }

  async analyze(input: {
    currentState: TriageThreadState | null;
    message: TriageMessage;
  }): Promise<TriageDecision> {
    try {
      const completion = await this.client.chat.completions.parse({
        messages: [
          {
            content: SYSTEM_PROMPT,
            role: "system",
          },
          {
            content: buildUserPrompt(input.message, input.currentState),
            role: "user",
          },
        ],
        model: this.model,
        response_format: zodResponseFormat(triageDecisionSchema, "triage_decision"),
      });

      const parsed = completion.choices[0]?.message.parsed;
      if (!parsed) {
        this.log.warn(
          { model: this.model },
          "OpenAI returned no parsed response, falling back to heuristic",
        );
        return this.fallback.analyze(input);
      }

      return parsed;
    } catch (error) {
      this.log.warn(
        { error, model: this.model },
        "OpenAI analysis failed, falling back to heuristic",
      );
      return this.fallback.analyze(input);
    }
  }
}

export function createTriageAnalyzer(options: CreateTriageAnalyzerOptions): TriageAnalyzer {
  const fallback = new HeuristicTriageAnalyzer();
  if (!options.apiKey) {
    return fallback;
  }

  return new OpenAiTriageAnalyzer(options.apiKey, options.model, fallback, options.logger);
}

function buildUserPrompt(message: TriageMessage, currentState: TriageThreadState | null): string {
  return [
    `Reporter: ${message.author.fullName}`,
    `Current status: ${currentState?.status ?? "new"}`,
    `Current summary: ${currentState?.summary ?? "none"}`,
    `Existing labels: ${(currentState?.labels ?? []).join(", ") || "none"}`,
    `Message: ${message.text}`,
  ].join("\n");
}

function normalizeText(text: string): string {
  return text
    .replace(/<@[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function detectCategory(text: string): TriageDecision["category"] {
  if (/\b(invoice|billing|refund|renewal|subscription|plan|charge)\b/i.test(text)) {
    return "billing";
  }

  if (/\b(access|login|permission|role|sso|auth|account)\b/i.test(text)) {
    return "access";
  }

  if (/\b(outage|500|error|bug|broken|failing|failure|incident|down)\b/i.test(text)) {
    return "bug";
  }

  return "question";
}

function detectPriority(
  text: string,
  category: TriageDecision["category"],
): TriageDecision["priority"] {
  if (/\b(urgent|blocked|everyone|multiple users|all users|outage|sev|500|down)\b/i.test(text)) {
    return "high";
  }

  if (category === "billing" || category === "access") {
    return "medium";
  }

  return "low";
}

function buildLabels(text: string, category: TriageDecision["category"]): string[] {
  const labels = new Set<string>(["needs-owner"]);

  if (/\b(customer|user|buyer|client)\b/i.test(text)) {
    labels.add("customer-impact");
  }

  if (category === "access") {
    labels.add("permissions");
  }

  if (category === "billing") {
    labels.add("billing-change");
  }

  if (category === "bug") {
    labels.add("repro-needed");
  }

  if (/\b(setup|configure|install|onboard)\b/i.test(text)) {
    labels.add("setup-help");
  }

  return [...labels].slice(0, 5);
}

function buildNextAction(
  category: TriageDecision["category"],
  priority: TriageDecision["priority"],
): string {
  switch (category) {
    case "access":
      return priority === "high"
        ? "Check permissions, confirm scope changes, and route to identity support now."
        : "Verify the affected role or SSO mapping, then assign identity support.";
    case "billing":
      return priority === "high"
        ? "Review the latest invoice or renewal event and page billing ops."
        : "Inspect the last plan or invoice change and assign billing ops.";
    case "bug":
      return priority === "high"
        ? "Capture impact, gather a repro, and escalate to engineering immediately."
        : "Reproduce the issue, capture logs, and assign an engineering owner.";
    case "question":
      return "Answer the question directly or route it to the product support queue.";
    default:
      return "Review the thread and assign the next owner.";
  }
}

function summarize(text: string, currentState: TriageThreadState | null): string {
  const compactText = text.slice(0, 180);
  if (currentState?.summary) {
    return `Update: ${compactText}`;
  }

  return compactText.endsWith(".") ? compactText : `${compactText}.`;
}
