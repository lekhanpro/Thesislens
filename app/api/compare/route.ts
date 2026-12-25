/**
 * POST /api/compare
 * Stateless: the client sends both papers' titles and text from localStorage.
 */

import { NextRequest, NextResponse } from "next/server";
import { toComparison } from "@/lib/ai-output";
import { ApiError, errorResponse, rateLimit, readJson, str } from "@/lib/api";
import { groqJson } from "@/lib/groq";
import { COMPARE_CHARS, MAX_STORED_CHARS, MAX_TITLE_CHARS } from "@/lib/limits";
import { paperExcerpt } from "@/lib/paper-parser";
import { comparePrompt } from "@/lib/prompts";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    rateLimit(req);
    const body = await readJson(req);

    if (body.paperId1 && body.paperId1 === body.paperId2) {
      throw new ApiError(400, "Cannot compare a paper with itself.");
    }
    const title1 = str(body.title1, MAX_TITLE_CHARS);
    const title2 = str(body.title2, MAX_TITLE_CHARS);
    if (!title1 || !title2) throw new ApiError(400, "Both title1 and title2 are required.");
    const text1 = str(body.text1, MAX_STORED_CHARS);
    const text2 = str(body.text2, MAX_STORED_CHARS);
    if (!text1 || !text2) throw new ApiError(400, "Both papers need text to compare.");

    const raw = await groqJson(
      comparePrompt(
        `Title: ${title1}\n\n${paperExcerpt(text1, COMPARE_CHARS)}`,
        `Title: ${title2}\n\n${paperExcerpt(text2, COMPARE_CHARS)}`
      ),
      4096,
      0.3
    );
    return NextResponse.json(toComparison(raw, title1, title2));
  } catch (err) {
    return errorResponse("compare", err);
  }
}
