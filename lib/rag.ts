/**
 * Chunking and BM25 retrieval in plain JS. Chunks live in the visitor's
 * localStorage and are searched in the browser when they ask a question.
 */

import { MAX_CHAT_CHUNKS, MAX_CHUNK_CHARS } from "@/lib/limits";
import type { Chunk, Section } from "@/lib/types";

const CHUNK_WORDS = 400;
const OVERLAP_WORDS = 60;

// ─── Chunking ──────────────────────────────────────────────────────────────

/** Leaves room for the "[Section: …]" label inside MAX_CHUNK_CHARS. */
const CHUNK_CHARS = MAX_CHUNK_CHARS - 200;
/** Scripts written without spaces arrive as one enormous "word"; cut those up. */
const LONG_WORD = /\S{1,200}/gu;

export function chunkSections(paperId: string, sections: Section[]): Chunk[] {
  const chunks: Chunk[] = [];

  for (const section of sections) {
    const words = section.content.match(LONG_WORD) ?? [];
    let start = 0;

    while (start < words.length) {
      let end = start;
      let chars = 0;
      while (end < words.length && end - start < CHUNK_WORDS && chars + words[end].length < CHUNK_CHARS) {
        chars += words[end].length + 1;
        end++;
      }
      chunks.push({
        id: crypto.randomUUID(),
        paperId,
        section: section.heading,
        text: `[Section: ${section.heading}]\n${words.slice(start, end).join(" ")}`,
      });
      if (end === words.length) break;
      start = Math.max(end - OVERLAP_WORDS, start + 1);
    }
  }

  return chunks;
}

// ─── Tokenising ────────────────────────────────────────────────────────────

const STOPWORDS = new Set([
  "a","an","the","in","on","at","to","for","of","with","by","from","is","are",
  "was","were","be","been","being","have","has","had","do","does","did","will",
  "would","could","should","may","might","shall","and","or","but","not","this",
  "that","these","those","as","it","its","we","our","they","their","i","my",
  "he","she","his","her","you","your","us","them","than","then","when","where",
  "which","who","how","what","more","also","can","into","if","so","up","about",
]);

function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter((w) => w.length > 1 && !STOPWORDS.has(w))
    // Match "limitations" with "limitation", but leave "loss" and "bias" alone.
    .map((w) => (w.length > 4 && /[^sui]s$/.test(w) ? w.slice(0, -1) : w));
}

// ─── Retrieval ─────────────────────────────────────────────────────────────

const K1 = 1.2;
const B = 0.75;

/**
 * Rank chunks against a query with BM25. A question that shares no words with the
 * paper ("What is this about?") gets the opening chunks, not nothing.
 */
export function searchChunks(chunks: Chunk[], query: string, topK = MAX_CHAT_CHUNKS): Chunk[] {
  const terms = [...new Set(tokenize(query))];
  const docs = chunks.map((chunk) => {
    const tokens = tokenize(chunk.text);
    const counts = new Map<string, number>();
    for (const t of tokens) counts.set(t, (counts.get(t) ?? 0) + 1);
    return { chunk, counts, length: tokens.length };
  });
  const avgLength = docs.reduce((sum, d) => sum + d.length, 0) / (docs.length || 1) || 1;

  const idf = new Map(
    terms.map((t) => {
      const df = docs.filter((d) => d.counts.has(t)).length;
      return [t, Math.log(1 + (docs.length - df + 0.5) / (df + 0.5))];
    })
  );

  const ranked = docs
    .map(({ chunk, counts, length }) => {
      let score = 0;
      for (const t of terms) {
        const tf = counts.get(t) ?? 0;
        score += (idf.get(t)! * tf * (K1 + 1)) / (tf + K1 * (1 - B + (B * length) / avgLength));
      }
      return { chunk, score };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .map((s) => s.chunk);

  return ranked.length ? ranked : chunks.slice(0, topK);
}
