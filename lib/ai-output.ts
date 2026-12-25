/**
 * Turns whatever JSON the model returned into the shapes the UI renders. The model
 * can omit fields or change their type; rendering an object as text crashes React.
 */

import { ApiError, objects } from "@/lib/api";
import type {
  ChatResponse, Citation, CompareResponse, GlossaryTerm, RelatedWorkNotes,
  SimplifiedSummary, VivaQuestion,
} from "@/lib/types";

type Raw = Record<string, unknown>;

function text(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(text).filter(Boolean).join("\n");
  return "";
}

function texts(value: unknown): string[] {
  return (Array.isArray(value) ? value : [value]).map(text).filter(Boolean);
}

/** Never return an empty result: the browser would cache it as if it were an answer. */
function required<T>(ok: unknown, value: T): T {
  if (!ok) throw new ApiError(502, "The AI service returned an incomplete answer. Please try again.");
  return value;
}

export function toSummary(raw: Raw): SimplifiedSummary {
  const overview = text(raw.overview);
  return required(overview, {
    overview,
    problem_statement: text(raw.problem_statement),
    methodology: text(raw.methodology),
    key_contributions: texts(raw.key_contributions),
    limitations: texts(raw.limitations),
    practical_implications: text(raw.practical_implications),
  });
}

export function toGlossary(raw: Raw): GlossaryTerm[] {
  const terms = objects(raw.terms)
    .map((t) => ({ term: text(t.term), definition: text(t.definition), context: text(t.context) }))
    .filter((t) => t.term && t.definition);
  return required(terms.length, terms);
}

export function toViva(raw: Raw): VivaQuestion[] {
  const questions = objects(raw.questions)
    .map((q) => {
      const difficulty = text(q.difficulty).toLowerCase();
      return {
        question: text(q.question),
        suggested_answer: text(q.suggested_answer),
        difficulty: (difficulty === "easy" || difficulty === "hard" ? difficulty : "medium") as VivaQuestion["difficulty"],
      };
    })
    .filter((q) => q.question && q.suggested_answer);
  return required(questions.length, questions);
}

export function toRelatedWork(raw: Raw): RelatedWorkNotes {
  const summary = text(raw.summary);
  return required(summary, {
    summary,
    themes: texts(raw.themes),
    key_references: objects(raw.key_references)
      .map((r) => ({ reference: text(r.reference), relevance: text(r.relevance), relationship: text(r.relationship) }))
      .filter((r) => r.reference),
    gaps: text(raw.gaps),
  });
}

export function toComparison(raw: Raw, title1: string, title2: string): CompareResponse {
  const dimensions = objects(raw.dimensions)
    .map((d) => ({ dimension: text(d.dimension), paper_1: text(d.paper_1), paper_2: text(d.paper_2) }))
    .filter((d) => d.dimension);
  return required(dimensions.length, {
    paper_1_title: title1,
    paper_2_title: title2,
    dimensions,
    verdict: text(raw.verdict),
  });
}

export function toChatResponse(raw: Raw, chunks: { section: string; text: string }[]): ChatResponse {
  const answer = text(raw.answer);
  const citations = verifyCitations(
    objects(raw.citations).map((c) => ({ section: text(c.section), excerpt: text(c.excerpt) })),
    chunks
  );
  const claimed = text(raw.confidence).toLowerCase();
  // An answer that quotes nothing from the paper cannot be a confident one.
  const confidence = !citations.length ? "low" : claimed === "high" || claimed === "low" ? claimed : "medium";
  return required(answer, { answer, citations, confidence });
}

// ─── Citations ──────────────────────────────────────────────────────────────

/** Compare words only: PDF text and model output differ in spacing, quotes and dashes. */
function words(value: string): string {
  return ` ${value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
}

/**
 * Keep only quotes that really occur in the excerpts the model was given, and label
 * each with the section it was found in rather than the one the model claimed.
 */
export function verifyCitations(
  citations: Citation[],
  chunks: { section: string; text: string }[]
): Citation[] {
  const sources = chunks.map((c) => ({ section: c.section, words: words(c.text) }));
  const seen = new Set<string>();

  return citations.flatMap(({ section, excerpt }) => {
    // The model may shorten a quote with an ellipsis; every part must match.
    const parts = excerpt.split(/\.{3}|…|\[\s*\]/).map(words).filter((p) => p.trim());
    const key = parts.join("|");
    if (key.trim().length < 8 || seen.has(key)) return [];

    const matches = sources.filter((s) => parts.every((p) => s.words.includes(p)));
    if (!matches.length) return [];
    seen.add(key);
    const claimed = matches.find((m) => words(m.section) === words(section));
    return [{ section: (claimed ?? matches[0]).section, excerpt }];
  });
}
