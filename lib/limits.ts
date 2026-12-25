/** Limits shared by the browser and the API routes, so both sides agree. */

export const MAX_PDF_MB = 10;
export const MAX_PDF_BYTES = MAX_PDF_MB * 1024 * 1024;
export const MAX_PDF_PAGES = 500;
/** Longest extracted text accepted. Keeps the request under Vercel's 4.5 MB body limit. */
export const MAX_PAPER_CHARS = 1_200_000;
export const MAX_BODY_BYTES = 4_000_000;
/** Text kept with the paper in localStorage. */
export const MAX_STORED_CHARS = 100_000;
/** Paper text sent to the model for one analysis (roughly 3k tokens). */
export const ANALYSIS_CHARS = 12_000;
/** Paper text sent to the model per paper in a comparison. */
export const COMPARE_CHARS = 6_000;

export const MAX_TITLE_CHARS = 300;
export const MAX_QUESTION_CHARS = 2_000;
export const MAX_SEARCH_CHARS = 300;
export const MAX_CHAT_CHUNKS = 5;
export const MAX_CHUNK_CHARS = 4_000;
export const MAX_HISTORY_MESSAGES = 6;
export const MAX_HISTORY_CHARS = 1_000;
