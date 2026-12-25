# 🔬 ThesisLens — AI Research Paper Explorer

Upload an academic PDF, get a plain-language summary, chat with it and see which sections the answers come from, compare papers, and prepare for your viva. One Next.js app, no database.

**Live:** https://thesislens.vercel.app

## Features

| Feature | How |
|---------|-----|
| 📄 PDF parsing | PDF.js reads the text in your browser; title, abstract, authors, sections and references are found from the layout and line structure |
| 🧠 First-year summary | A Groq-hosted LLM explains the paper for a first-year student |
| 💬 Chat with citations | BM25 finds the relevant passages, the LLM answers from them, and every quote is checked against the paper before it is shown |
| ⚖️ Paper comparison | Side by side across 7 dimensions |
| 📖 Glossary | Technical terms, defined simply |
| 🎓 Viva preparation | Questions and answers marked easy, medium or hard |
| 🔗 Related work | Themes, key references and gaps |
| 🔍 Reference search | Tavily search restricted to academic sites, or links to arXiv and Semantic Scholar when it is not configured |

## How it works

```
Browser                                      Next.js API routes (stateless)
PDF ── PDF.js ── text ─────────────────────▶ /api/process            sections, references, chunks
localStorage ◀─ paper + chunks ─────────────
paper text ────────────────────────────────▶ /api/analysis/[id]/…    summary, glossary, viva, related_work
BM25 picks passages ── passages + question ▶ /api/chat/[id]          answer + verified quotes
two papers ────────────────────────────────▶ /api/compare
query ─────────────────────────────────────▶ /api/search-references
```

Papers, results and chats are saved only in the browser that created them. The PDF file is never uploaded, but its text passes through the API routes, and the parts being analysed are sent to Groq.

### Limits

- PDFs up to 10 MB and 500 pages, with selectable text. Scans are not supported.
- For long papers, summaries, glossaries and viva questions use the abstract plus the opening and closing pages. Chat searches the whole paper.
- Section detection is heuristic and depends on the PDF's layout.
- Each visitor can make 20 AI or search requests a minute. The counter is in memory per server instance, so it only slows abuse down.
- Browser storage (usually about 5 MB) limits how many papers fit.

## Run it locally

Needs Node.js 22.13 or later.

```bash
git clone https://github.com/lekhanpro/Thesislens.git
cd Thesislens
npm install
cp .env.example .env.local   # then set GROQ_API_KEY
npm run dev                  # http://localhost:3000
```

| Variable | Required | Description |
|----------|----------|-------------|
| `GROQ_API_KEY` | Yes | Key from [console.groq.com](https://console.groq.com) |
| `GROQ_MODEL` | No | Default `openai/gpt-oss-120b`. If the model you set has been shut down, the default is used |
| `TAVILY_API_KEY` | No | Key from [app.tavily.com](https://app.tavily.com), for live reference search |

## Checks

```bash
npm run lint
npm run typecheck
npm test         # no network or API key needed
npm run build
```

## Deploy

Import the repository in Vercel with the Next.js preset, set the variables above, and deploy. No storage integration is needed.

## License

[MIT](LICENSE)
