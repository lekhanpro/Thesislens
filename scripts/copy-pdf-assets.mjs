// PDF.js needs its character maps at runtime to read some non-Latin PDFs.
// Serve them from this site instead of a third-party CDN.
import { cpSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
cpSync(
  fileURLToPath(new URL("node_modules/pdfjs-dist/cmaps", root)),
  fileURLToPath(new URL("public/pdfjs/cmaps", root)),
  { recursive: true }
);
