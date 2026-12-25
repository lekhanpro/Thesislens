/**
 * POST /api/analysis/[id]/[type]
 * type = summary | glossary | viva | related_work
 *
 * Stateless: the client sends the paper text and caches the result in localStorage.
 */

import { NextRequest, NextResponse } from "next/server";
import { toGlossary, toRelatedWork, toSummary, toViva } from "@/lib/ai-output";
import { ApiError, errorResponse, objects, rateLimit, readJson, str } from "@/lib/api";
import { groqJson } from "@/lib/groq";
import { ANALYSIS_CHARS, MAX_STORED_CHARS, MAX_TITLE_CHARS } from "@/lib/limits";
import { paperExcerpt } from "@/lib/paper-parser";
import { glossaryPrompt, relatedWorkPrompt, summaryPrompt, vivaPrompt } from "@/lib/prompts";

export const maxDuration = 60;

const VALID_TYPES = ["summary", "glossary", "viva", "related_work"];

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; type: string }> }
) {
  const { id, type } = await params;
  try {
    if (!VALID_TYPES.includes(type)) {
      throw new ApiError(400, `Invalid analysis type. Must be one of: ${VALID_TYPES.join(", ")}`);
    }
    rateLimit(req);
    const body = await readJson(req);

    const fullText =
      str(body.fullText, MAX_STORED_CHARS) ||
      objects(body.chunks)
        .map((c) => str(c.text, MAX_STORED_CHARS))
        .join("\n\n");
    const abstract = str(body.abstract, 3_000);
    if (!fullText && !abstract) throw new ApiError(400, "The paper has no text to analyse.");

    const title = str(body.title, MAX_TITLE_CHARS) || "Untitled";
    const paper = `Title: ${title}\n\nAbstract: ${abstract}\n\n${paperExcerpt(fullText, ANALYSIS_CHARS)}`;

    return NextResponse.json({ paperId: id, type, data: await analyse(type, paper, body.references) });
  } catch (err) {
    return errorResponse("analysis", err);
  }
}

async function analyse(type: string, paper: string, references: unknown) {
  switch (type) {
    case "summary":
      return toSummary(await groqJson(summaryPrompt(paper), 3000, 0.3));
    case "glossary":
      return toGlossary(await groqJson(glossaryPrompt(paper), 3500, 0.2));
    case "viva":
      return toViva(await groqJson(vivaPrompt(paper), 4096, 0.4));
    default: {
      const refs = objects(references)
        .map((r) => `[${Number(r.index) || "?"}] ${str(r.text, 500)}`)
        .join("\n")
        .slice(0, 3000);
      return toRelatedWork(await groqJson(relatedWorkPrompt(paper, refs), 3000, 0.3));
    }
  }
}
