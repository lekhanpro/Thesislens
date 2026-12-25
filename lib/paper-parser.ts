/**
 * Finds the title, authors, abstract, sections and references in text extracted
 * from a PDF. Relies on the text keeping its line breaks (see lib/pdf-extract.ts).
 */

import type { Section, Reference } from "@/lib/types";

export interface ParsedPaper {
  title: string;
  abstract: string;
  authors: string;
  sections: Section[];
  references: Reference[];
}

const UNTITLED = "Untitled Paper";
const MAX_REFERENCES = 80;

/** @param titleHint the text set in the largest type on page one, if known */
export function parsePaper(rawText: string, titleHint = ""): ParsedPaper {
  const text = joinHyphenated(rawText);
  const lines = text.slice(0, 5_000).split("\n").map((l) => l.trim()).filter(Boolean);
  const title = titleHint || extractTitle(lines);
  const sections = extractSections(text);
  return {
    title,
    authors: extractAuthors(lines, title),
    abstract: extractAbstract(text),
    sections,
    references: extractReferences(sections),
  };
}

/** Rejoin words that the PDF broke across lines: "trans-\nformer". */
function joinHyphenated(text: string): string {
  return text.replace(/(\p{Ll})-\n(\p{Ll})/gu, "$1$2");
}

// ─── Front matter ───────────────────────────────────────────────────────────

function extractTitle(lines: string[]): string {
  const titleLines: string[] = [];
  for (const line of lines.slice(0, 6)) {
    if (/abstract|@|university|department|institute|introduction/i.test(line)) break;
    if (line.length >= 8) {
      titleLines.push(line);
      if (titleLines.length >= 2) break;
    }
  }
  return titleLines.join(" ").slice(0, 300) || UNTITLED;
}

function extractAuthors(lines: string[], title: string): string {
  const flat = (s: string) => s.toLowerCase().replace(/\s+/g, "");
  const flatTitle = flat(title);
  const first = lines.findIndex((l) => l.length > 3 && flatTitle.includes(flat(l)));
  if (first === -1) return "Unknown Authors";

  const authors: string[] = [];
  for (const line of lines.slice(first, first + 15)) {
    if (flatTitle.includes(flat(line))) continue;
    if (/abstract|introduction|keywords/i.test(line)) break;
    if (line.length > 3 && !line.includes("@")) authors.push(line.slice(0, 200));
    if (authors.length >= 3) break;
  }
  return authors.join(", ") || "Unknown Authors";
}

function extractAbstract(text: string): string {
  const match = text
    .slice(0, 30_000)
    .match(
      /\babstract\b[\s:.\-—–]*([\s\S]{100,3000}?)(?=\n\s*(?:(?:1|I)\.?\s+introduction|introduction\s*\n|key\s?words|index terms|ccs concepts)|\n\s*\n)/i
    );
  if (match) return match[1].replace(/\s+/g, " ").trim();

  // Fallback: the first big paragraph after the title block
  const paragraph = text.split(/\n\s*\n/).slice(1, 5).find((p) => p.trim().length > 150);
  return paragraph?.replace(/\s+/g, " ").trim().slice(0, 3000) ?? "";
}

// ─── Sections ───────────────────────────────────────────────────────────────

const NUMBER = String.raw`(?:(?:\d{1,2}(?:\.\d{1,2}){0,3}|[IVX]{1,5})\.?\s+)`;
const KNOWN_HEADING = new RegExp(
  `^${NUMBER}?(?:abstract|introduction|background|motivation|preliminaries|related works?|literature review|` +
    `methods?|methodology|materials and methods|approach|model|experiments?|experimental (?:setup|results)|evaluation|` +
    `results|results and discussion|findings|discussion|analysis|limitations|future work|conclusions?|` +
    `conclusions? and future work|discussion and conclusions?|acknowledge?ments?|references|bibliography|works cited|` +
    `appendix|appendices|supplementary materials?)\\s*:?$`,
  "i"
);
const NUMBERED_HEADING = new RegExp(`^${NUMBER}\\p{Lu}[^\\n]{2,80}$`, "u");
const CAPS_HEADING = /^(?=.*[A-Z]{5})[A-Z][A-Z\s&-]{4,60}$/;
const REFERENCES_HEADING = new RegExp(`^${NUMBER}?(?:references|bibliography|works cited)\\s*:?$`, "i");

function isHeading(line: string, inReferences: boolean): boolean {
  if (line.length > 90) return false;
  if (KNOWN_HEADING.test(line) && /^[\p{Lu}\d]/u.test(line)) return true;
  if (inReferences) return /^appendix\b/i.test(line); // "12. Smith, J." is an entry
  if (/[.,;:]$/.test(line) || line.split(/\s+/).length > 12) return false; // a list item or sentence
  return NUMBERED_HEADING.test(line) || CAPS_HEADING.test(line);
}

function extractSections(text: string): Section[] {
  const sections: Section[] = [];
  let heading = "Title and front matter";
  let content: string[] = [];

  const flush = () => {
    const body = content.join("\n").trim();
    if (body.length > 20) sections.push({ heading, content: body });
    content = [];
  };

  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const inlineAbstract = line.match(/^abstract\s*[—–:.-]+\s*(\S.*)$/i);
    if (inlineAbstract) {
      flush();
      heading = "Abstract";
      content.push(inlineAbstract[1]);
    } else if (line && isHeading(line, REFERENCES_HEADING.test(heading))) {
      flush();
      heading = line.replace(/\s*:$/, "");
    } else {
      content.push(line);
    }
  }
  flush();

  return sections.length ? sections : [{ heading: "Full Text", content: text }];
}

// ─── References ─────────────────────────────────────────────────────────────

/** Where the reference list starts, or -1. The last match, because a contents page may list it too. */
function referencesStart(text: string): number {
  const heading = new RegExp(`(?:^|\\n)[ \\t]*${NUMBER}?(?:references|bibliography|works cited)[ \\t]*:?[ \\t]*(?=\\n)`, "gi");
  return [...text.matchAll(heading)].at(-1)?.index ?? -1;
}

function extractReferences(sections: Section[]): Reference[] {
  // The last one, because a contents page may list "References" too
  const section = sections.filter((s) => REFERENCES_HEADING.test(s.heading)).at(-1);
  if (!section) return [];
  const list = `\n${section.content.slice(0, 40_000)}`;

  // "[1] …" or "1. …", each running until the next numbered entry
  for (const pattern of [
    /\n\s*\[(\d{1,3})\]\s+([\s\S]+?)(?=\n\s*\[\d{1,3}\]\s|\n\s*\n|$)/g,
    /\n\s*(\d{1,3})\.\s+([\s\S]+?)(?=\n\s*\d{1,3}\.\s|\n\s*\n|$)/g,
  ]) {
    const entries = [...list.matchAll(pattern)];
    // An appendix can follow the list and cite works again: stop once the numbers go back
    const end = entries.findIndex((m, i) => i > 0 && Number(m[1]) <= Number(entries[i - 1][1]));
    const numbered = end === -1 ? entries : entries.slice(0, end);
    if (numbered.length > 1) {
      return numbered.slice(0, MAX_REFERENCES).map((m) => ({
        index: Number(m[1]),
        text: m[2].replace(/\s+/g, " ").trim().slice(0, 500),
      }));
    }
  }

  return list
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 20)
    .slice(0, MAX_REFERENCES)
    .map((l, i) => ({ index: i + 1, text: l.slice(0, 500) }));
}

// ─── Excerpts ───────────────────────────────────────────────────────────────

/**
 * Shorten a paper to fit a limit, keeping the opening and the end of the body
 * (where conclusions and limitations are) and dropping the reference list.
 */
export function paperExcerpt(text: string, max: number): string {
  if (text.length <= max) return text;
  const start = referencesStart(text);
  // Ignore a "references" line near the top; it cannot be the real list.
  const body = start > text.length * 0.3 ? text.slice(0, start) : text;
  if (body.length <= max) return body;
  const gap = "\n[…]\n";
  const tail = Math.floor(max / 3);
  return body.slice(0, max - tail - gap.length) + gap + body.slice(-tail);
}
