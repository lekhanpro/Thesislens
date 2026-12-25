/**
 * Reads a PDF in the browser with PDF.js. Only the text leaves the visitor's machine.
 */

import { MAX_PAPER_CHARS, MAX_PDF_BYTES, MAX_PDF_MB, MAX_PDF_PAGES, MAX_TITLE_CHARS } from "@/lib/limits";

/** The parts of a PDF.js text item used here. */
export interface TextItem {
  str: string;
  hasEOL: boolean;
  height: number;
  transform: number[];
}

const isRotated = (item: TextItem) => Math.abs(item.transform[1]) > 0.01;

/** Page text with its line breaks: headings can only be recognised line by line. */
export function itemsToText(items: TextItem[]): string {
  return items
    .map((i) => i.str + (i.hasEOL ? "\n" : ""))
    .join("")
    .replace(/[﻿​-‍￿\0]/g, "")
    .replace(/[ \t]+/g, " ");
}

/** The title is normally the largest text on the first page. */
export function guessTitle(items: TextItem[]): string {
  const bySize = new Map<number, string>();
  for (const item of items) {
    if (!item.str.trim() || isRotated(item)) continue;
    const size = Math.round(item.height);
    bySize.set(size, `${bySize.get(size) ?? ""} ${item.str}`);
  }
  // A lone body size means there is no visual hierarchy to go by.
  if (bySize.size < 2) return "";
  for (const [, text] of [...bySize].sort((a, b) => b[0] - a[0])) {
    const title = text.replace(/\s+/g, " ").trim();
    // Skip logos and drop caps
    if (title.length >= 8 && title.includes(" ")) return title.length <= MAX_TITLE_CHARS ? title : "";
  }
  return "";
}

export async function extractPdf(file: File): Promise<{ text: string; title: string; numPages: number }> {
  if (file.size > MAX_PDF_BYTES) {
    throw new Error(`This file is too large. The maximum is ${MAX_PDF_MB} MB.`);
  }
  const data = new Uint8Array(await file.arrayBuffer());
  if (!new TextDecoder("latin1").decode(data.subarray(0, 1024)).includes("%PDF-")) {
    throw new Error("This file is not a PDF.");
  }

  // The legacy build also runs in browsers that lack the newest JavaScript features.
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
    import.meta.url
  ).toString();

  const task = pdfjs.getDocument({ data, cMapUrl: "/pdfjs/cmaps/", cMapPacked: true });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > MAX_PDF_PAGES) {
      throw new Error(`This PDF has ${pdf.numPages} pages. The maximum is ${MAX_PDF_PAGES}.`);
    }
    const pages: string[] = [];
    let title = "";
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      let items = (await page.getTextContent()).items.filter((i) => "str" in i) as TextItem[];
      if (n === 1) {
        items = items.filter((i) => !isRotated(i)); // the arXiv stamp in the margin
        title = guessTitle(items);
      }
      pages.push(itemsToText(items));
      page.cleanup();
    }
    const text = pages.join("\n\n");
    if (text.replace(/\s/g, "").length < 100) {
      throw new Error("No readable text was found. This PDF may be scanned or image-only.");
    }
    if (text.length > MAX_PAPER_CHARS) {
      throw new Error("This document contains too much text to analyse. Try a single paper or chapter.");
    }
    return { text, title, numPages: pdf.numPages };
  } catch (err) {
    const name = (err as Error).name;
    if (name === "PasswordException") throw new Error("This PDF is password-protected. Remove the password and try again.");
    if (name === "InvalidPDFException") throw new Error("This PDF is damaged and could not be read.");
    throw err;
  } finally {
    await task.destroy();
  }
}
