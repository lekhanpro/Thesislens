/**
 * Groq LLM client wrapper. Server-side only: never import it in client components.
 */

import Groq from "groq-sdk";
import { ApiError } from "@/lib/api";
import type { Prompt } from "@/lib/prompts";

export const DEFAULT_MODEL = "openai/gpt-oss-120b";

/** Models Groq has shut down that this app used to default to or suggest. */
const RETIRED_MODELS = new Set(["llama-3.3-70b-versatile", "llama-3.1-8b-instant"]);

const MAX_ATTEMPTS = 2;
/** The routes may run for 60 seconds; leave time to send an answer. */
const TOTAL_BUDGET_MS = 52_000;

/** GROQ_MODEL, unless it is unset or names a model that no longer exists. */
export function resolveModel(configured = process.env.GROQ_MODEL): string {
  const model = configured?.trim();
  return model && !RETIRED_MODELS.has(model) ? model : DEFAULT_MODEL;
}

function getClient(): Groq {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    console.error("[groq] GROQ_API_KEY is not set. Get a key at https://console.groq.com");
    throw new ApiError(503, "The AI service is not configured on this server.");
  }
  return new Groq({ apiKey, maxRetries: 0 });
}

function errorCode(err: unknown): string {
  const body = (err as { error?: { code?: string; error?: { code?: string } } }).error;
  return body?.error?.code ?? body?.code ?? "";
}

/** Generate a JSON object. Throws an ApiError that says honestly what went wrong. */
export async function groqJson(
  { system, user }: Prompt,
  maxTokens = 4096,
  temperature = 0.2
): Promise<Record<string, unknown>> {
  const client = getClient();
  const deadline = Date.now() + TOTAL_BUDGET_MS;
  let model = resolveModel();
  let failure = new ApiError(502, "The AI service gave no usable answer. Please try again.");

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const timeout = deadline - Date.now();
    if (timeout < 1_000) break;
    try {
      const response = await client.chat.completions.create(
        {
          model,
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
          max_completion_tokens: maxTokens,
          temperature,
          response_format: { type: "json_object" },
          // Reasoning tokens count towards the limit above, so keep them short.
          ...(model.startsWith("openai/gpt-oss") && { reasoning_effort: "low" as const }),
        },
        { timeout }
      );
      const parsed = parseJsonObject(response.choices[0]?.message?.content ?? "");
      if (parsed) return parsed;
      console.error(`[groq] Attempt ${attempt}: the reply was not a JSON object`);
    } catch (err) {
      const status = (err as { status?: number }).status;
      const code = errorCode(err);
      console.error(`[groq] Attempt ${attempt} failed: ${status ?? ""} ${code} ${(err as Error).message}`);

      if (err instanceof Groq.APIConnectionTimeoutError) {
        throw new ApiError(504, "The AI service took too long to answer. Please try again.");
      }
      if (status === 429) {
        throw new ApiError(429, "The AI service is at its usage limit. Please wait a minute and try again.");
      }
      if (status === 401 || status === 403) {
        throw new ApiError(503, "The AI service rejected this server's credentials.");
      }
      if (status === 413) {
        throw new ApiError(413, "This text is too long for the AI service.");
      }
      if (code === "model_decommissioned" || code === "model_not_found" || status === 404) {
        failure = new ApiError(503, "The configured AI model is no longer available.");
        if (model === DEFAULT_MODEL) throw failure;
        model = DEFAULT_MODEL;
      } else if (status && status < 500 && code !== "json_validate_failed") {
        throw new ApiError(502, "The AI service could not process this request.");
      } else {
        failure = new ApiError(502, "The AI service is not responding properly. Please try again.");
      }
    }
  }
  throw failure;
}

/** Parse a model reply, tolerating code fences, surrounding text and trailing commas. */
export function parseJsonObject(raw: string): Record<string, unknown> | null {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end < start) return null;
  const candidate = raw.slice(start, end + 1);
  for (const text of [candidate, candidate.replace(/,(\s*[}\]])/g, "$1")]) {
    try {
      return JSON.parse(text);
    } catch {
      // Try the next form.
    }
  }
  return null;
}
