/**
 * POST /api/chat/[id] — Stateless RAG chat with a paper.
 * The client sends the chunks it retrieved and the question. Quotes in the
 * answer are checked against those chunks before they are returned.
 */

import { NextRequest, NextResponse } from "next/server";
import { toChatResponse } from "@/lib/ai-output";
import { ApiError, errorResponse, objects, rateLimit, readJson, str } from "@/lib/api";
import { groqJson } from "@/lib/groq";
import {
  MAX_CHAT_CHUNKS, MAX_CHUNK_CHARS, MAX_HISTORY_CHARS, MAX_HISTORY_MESSAGES, MAX_QUESTION_CHARS,
} from "@/lib/limits";
import { chatPrompt } from "@/lib/prompts";
import type { ChatResponse } from "@/lib/types";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    rateLimit(req);
    const body = await readJson(req, 500_000);

    const message = str(body.message, MAX_QUESTION_CHARS + 1);
    if (!message) throw new ApiError(400, "Message is required.");
    if (message.length > MAX_QUESTION_CHARS) {
      throw new ApiError(400, `Questions can be at most ${MAX_QUESTION_CHARS} characters long.`);
    }

    const chunks = objects(body.chunks)
      .slice(0, MAX_CHAT_CHUNKS)
      .map((c) => ({ section: str(c.section, 200) || "Paper", text: str(c.text, MAX_CHUNK_CHARS) }))
      .filter((c) => c.text);

    if (chunks.length === 0) {
      return NextResponse.json({
        answer:
          "I couldn't find relevant information in this paper to answer your question. " +
          "Try rephrasing or asking about a specific section.",
        citations: [],
        confidence: "low",
      } satisfies ChatResponse);
    }

    const context = chunks.map((c, i) => `[Context ${i + 1} — ${c.section}]\n${c.text}`).join("\n\n");
    const history = objects(body.chatHistory)
      .slice(-MAX_HISTORY_MESSAGES)
      .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${str(m.content, MAX_HISTORY_CHARS)}`)
      .join("\n");

    const raw = await groqJson(chatPrompt(context, history, message), 2048, 0.2);
    return NextResponse.json(toChatResponse(raw, chunks));
  } catch (err) {
    return errorResponse("chat", err);
  }
}

// Kept for API compatibility — history is client-managed (localStorage)
export async function GET() {
  return NextResponse.json({ messages: [] });
}

export async function DELETE() {
  return NextResponse.json({ message: "Chat history cleared." });
}
