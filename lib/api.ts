/** Request handling shared by the API routes: body validation, rate limiting, error responses. */

import { NextResponse } from "next/server";
import { MAX_BODY_BYTES } from "@/lib/limits";

/** An error whose message is safe to show to the visitor. */
export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = "ApiError";
  }
}

export function errorResponse(scope: string, err: unknown): NextResponse {
  if (err instanceof ApiError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  console.error(`[${scope}]`, err);
  return NextResponse.json(
    { error: "Something went wrong on our side. Please try again." },
    { status: 500 }
  );
}

/**
 * Read a JSON object body. Requiring application/json also stops other sites
 * from posting here with a plain form, because browsers preflight that type.
 */
export async function readJson(req: Request, maxBytes = MAX_BODY_BYTES): Promise<Record<string, unknown>> {
  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    throw new ApiError(415, "Send the request as application/json.");
  }
  const tooLarge = new ApiError(413, "That request is too large.");
  if (Number(req.headers.get("content-length")) > maxBytes) throw tooLarge;
  const raw = await req.text();
  if (Buffer.byteLength(raw) > maxBytes) throw tooLarge;

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new ApiError(400, "The request body is not valid JSON.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError(400, "The request body must be a JSON object.");
  }
  return body as Record<string, unknown>;
}

/** A trimmed, length-capped string; anything that is not a string becomes "". */
export function str(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** The plain objects in an array; anything else becomes []. */
export function objects(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v) => v && typeof v === "object" && !Array.isArray(v));
}

// ─── Rate limiting ──────────────────────────────────────────────────────────

const WINDOW_MS = 60_000;
const MAX_REQUESTS = 20;
const hits = new Map<string, { count: number; resetAt: number }>();

/**
 * Per-visitor limit for the routes that spend API credit. It lives in memory, so
 * each serverless instance counts separately: it slows abuse down, no more.
 */
export function rateLimit(req: Request, now = Date.now()): void {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  if (hits.size > 5_000) {
    for (const [key, hit] of hits) if (hit.resetAt <= now) hits.delete(key);
  }
  const hit = hits.get(ip);
  if (!hit || hit.resetAt <= now) {
    hits.set(ip, { count: 1, resetAt: now + WINDOW_MS });
  } else if (++hit.count > MAX_REQUESTS) {
    throw new ApiError(429, "Too many requests. Please wait a minute and try again.");
  }
}
