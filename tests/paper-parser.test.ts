import { describe, expect, it } from "vitest";
import { guessTitle, itemsToText, type TextItem } from "@/lib/pdf-extract";
import { paperExcerpt, parsePaper } from "@/lib/paper-parser";

const filler = "We measure how sleep affects recall in adults over several weeks of observation. ".repeat(4).trim();

const PAPER = `Sleep and Memory: A Controlled Study
Jane Zhang, Omar Khan
University of Somewhere
jane@example.org
Abstract
${filler}
1 Introduction
${filler}
I found this surprising.
2 Related Work
${filler}
1. We propose a new protocol.
3.1 Sampling and recruit-
ment of adults
3. Results and Discussion
The trans-
former improved recall to 84 percent.
References
[1] A. Zhang and Z. Li. Sleep stages.
Journal of Sleep, 2019. Cited in [2] as well.
[2] B. Khan. Memory. 2020.
Appendix A
${filler}`;

describe("parsePaper", () => {
  const paper = parsePaper(PAPER, "Sleep and Memory: A Controlled Study");
  const headings = paper.sections.map((s) => s.heading);

  it("finds the title and authors", () => {
    expect(paper.title).toBe("Sleep and Memory: A Controlled Study");
    expect(paper.authors).toBe("Jane Zhang, Omar Khan, University of Somewhere");
  });

  it("splits numbered and unnumbered headings into sections", () => {
    expect(headings).toEqual([
      "Title and front matter", "Abstract", "1 Introduction", "2 Related Work",
      "3. Results and Discussion", "References", "Appendix A",
    ]);
  });

  it("ends the abstract at the introduction", () => {
    expect(paper.abstract).toBe(filler);
  });

  it("rejoins words hyphenated across lines", () => {
    expect(paper.sections.find((s) => s.heading.startsWith("3."))?.content).toContain("The transformer improved");
  });

  it("keeps whole references, including names with a Z and inner citations", () => {
    expect(paper.references).toEqual([
      { index: 1, text: "A. Zhang and Z. Li. Sleep stages. Journal of Sleep, 2019. Cited in [2] as well." },
      { index: 2, text: "B. Khan. Memory. 2020." },
    ]);
  });

  it("does not turn numbered references into sections", () => {
    const { sections, references } = parsePaper(`Introduction\n${filler}\nReferences\n1. Smith J, Sleep\n2. Jones K, Memory`);
    expect(sections.map((s) => s.heading)).toEqual(["Introduction", "References"]);
    expect(references).toHaveLength(2);
  });

  it("ignores citations in an appendix that follows the references", () => {
    const { references } = parsePaper(`Introduction\n${filler}\nReferences\n[1] First work\n[2] Second work\nA. Details\nas shown in\n[1] and also here`);
    expect(references.map((r) => r.index)).toEqual([1, 2]);
  });

  it("recognises an abstract that starts on its heading line", () => {
    const { sections, abstract } = parsePaper(`A Title Here\nAbstract—${filler}\nI. INTRODUCTION\n${filler}`);
    expect(sections.map((s) => s.heading)).toEqual(["Abstract", "I. INTRODUCTION"]);
    expect(abstract).toBe(filler);
  });

  it("copes with text that has no structure", () => {
    const paper = parsePaper("short");
    expect(paper.sections).toEqual([{ heading: "Full Text", content: "short" }]);
    expect(paper.title).toBe("Untitled Paper");
  });
});

describe("paperExcerpt", () => {
  it("keeps the conclusion and drops the reference list", () => {
    const text = `START ${"x ".repeat(5000)}CONCLUSION\nReferences\n${"[1] ref\n".repeat(2000)}`;
    const excerpt = paperExcerpt(text, 1000);
    expect(excerpt.length).toBeLessThanOrEqual(1000);
    expect(excerpt).toMatch(/^START/);
    expect(excerpt).toMatch(/CONCLUSION$/);
  });
});

describe("PDF text items", () => {
  const item = (str: string, height: number, hasEOL = true, rotated = false): TextItem => ({
    str, height, hasEOL, transform: rotated ? [0, height, -height, 0, 0, 0] : [height, 0, 0, height, 0, 0],
  });
  const page = [
    item("arXiv:1234.5678 [cs.CL]", 20, true, true),
    item("Sleep and Memory:", 17), item("A Study", 17),
    item("Jane", 10, false), item(" ", 0, false), item("Zhang", 10),
  ];

  it("keeps line breaks", () => {
    expect(itemsToText(page.slice(1))).toBe("Sleep and Memory:\nA Study\nJane Zhang\n");
  });

  it("takes the largest upright text as the title", () => {
    expect(guessTitle(page)).toBe("Sleep and Memory: A Study");
  });
});
