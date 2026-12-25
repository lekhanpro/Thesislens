/**
 * POST /api/process
 * Receives text the browser extracted from a PDF, and returns the structured
 * paper and its chunks. Nothing is stored here: the client keeps both in localStorage.
 */

import { NextRequest, NextResponse } from "next/server";
import { ApiError, errorResponse, readJson, str } from "@/lib/api";
import { MAX_PAPER_CHARS, MAX_STORED_CHARS, MAX_TITLE_CHARS } from "@/lib/limits";
import { paperExcerpt, parsePaper } from "@/lib/paper-parser";
import { chunkSections } from "@/lib/rag";
import type { Paper } from "@/lib/types";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const body = await readJson(req);

    const filename = str(body.filename, 255);
    if (!filename.toLowerCase().endsWith(".pdf")) {
      throw new ApiError(400, "Only PDF files are accepted.");
    }
    const text = str(body.clientText, MAX_PAPER_CHARS + 1);
    if (!text) throw new ApiError(400, "No text was extracted from the PDF.");
    if (text.length > MAX_PAPER_CHARS) {
      throw new ApiError(413, "This document contains too much text to analyse.");
    }

    const id = crypto.randomUUID();
    const parsed = parsePaper(text, str(body.clientTitle, MAX_TITLE_CHARS));
    const pages = Math.floor(Number(body.clientTotalPages));

    const paper: Paper = {
      id,
      title: parsed.title,
      abstract: parsed.abstract,
      authors: parsed.authors,
      filename,
      totalPages: pages > 0 ? pages : 1,
      totalSections: parsed.sections.length,
      uploadedAt: new Date().toISOString(),
      status: "ready",
      references: parsed.references,
      fullText: paperExcerpt(text, MAX_STORED_CHARS),
    };

    return NextResponse.json({ paper, chunks: chunkSections(id, parsed.sections) }, { status: 201 });
  } catch (err) {
    return errorResponse("process", err);
  }
}
