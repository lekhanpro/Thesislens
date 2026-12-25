import { describe, expect, it } from "vitest";
import { verifyCitations } from "@/lib/ai-output";
import { MAX_CHUNK_CHARS } from "@/lib/limits";
import { chunkSections, searchChunks } from "@/lib/rag";

const words = (n: number, prefix = "w") => Array.from({ length: n }, (_, i) => `${prefix}${i}`).join(" ");

describe("chunkSections", () => {
  it("overlaps chunks and labels them with their section", () => {
    const chunks = chunkSections("p", [{ heading: "Methods", content: words(700) }]);
    expect(chunks).toHaveLength(2);
    expect(chunks[1].text).toMatch(/^\[Section: Methods\]\nw340 /);
    expect(chunks[1].text).toMatch(/w699$/);
  });

  it("bounds chunks of text written without spaces", () => {
    const chunks = chunkSections("p", [{ heading: "方法", content: "字".repeat(9000) }]);
    expect(chunks.length).toBeGreaterThan(2);
    for (const c of chunks) expect(c.text.length).toBeLessThanOrEqual(MAX_CHUNK_CHARS);
  });
});

describe("searchChunks", () => {
  const chunks = chunkSections("p", [
    { heading: "Introduction", content: "This paper studies sleep. The paper is a paper about sleep in general." },
    { heading: "Limitations", content: "One limitation of the paper is its small sample." },
    { heading: "Résultats", content: "La mémoire s'améliore nettement après une nuit complète." },
  ]);
  const top = (q: string) => searchChunks(chunks, q)[0].section;

  it("ranks rare words above common ones and matches plurals", () => {
    expect(top("What are the limitations of this paper?")).toBe("Limitations");
  });

  it("matches words with accents", () => {
    expect(top("mémoire")).toBe("Résultats");
  });

  it("falls back to the opening when nothing matches", () => {
    expect(searchChunks(chunks, "What is this about?")).toHaveLength(3);
  });
});

describe("verifyCitations", () => {
  const chunks = [
    { section: "1 Introduction", text: "Sleep improves recall — by “84 percent” in adults." },
    { section: "4 Limits", text: "The sample was small and drawn from one city." },
  ];
  const check = (section: string, excerpt: string) => verifyCitations([{ section, excerpt }], chunks);

  it("accepts a quote despite different punctuation and spacing", () => {
    expect(check("1 Introduction", 'improves recall - by "84 percent"')).toHaveLength(1);
  });

  it("drops invented and paraphrased quotes", () => {
    expect(check("1 Introduction", "sleep doubles recall in children")).toEqual([]);
    expect(check("1 Introduction", "")).toEqual([]);
  });

  it("corrects the section to where the quote was found", () => {
    expect(check("Results", "The sample was small")[0].section).toBe("4 Limits");
  });

  it("accepts an elided quote only if every part is present", () => {
    expect(check("4 Limits", "The sample was small … from one city")).toHaveLength(1);
    expect(check("4 Limits", "The sample was small ... from ten cities")).toEqual([]);
  });

  it("removes duplicates", () => {
    const c = { section: "4 Limits", excerpt: "The sample was small" };
    expect(verifyCitations([c, c], chunks)).toHaveLength(1);
  });
});
