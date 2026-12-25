/**
 * POST /api/search-references
 * Searches the web for academic references using Tavily API.
 * Body: { query: string, searchType?: "paper"|"author"|"citation"|"topic" }
 */

import { NextRequest, NextResponse } from "next/server";
import { ApiError, errorResponse, objects, rateLimit, readJson, str } from "@/lib/api";
import { MAX_SEARCH_CHARS } from "@/lib/limits";

export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  publishedDate?: string;
  source: string;
  relevanceScore: number;
}

export interface SearchResponse {
  query: string;
  results: SearchResult[];
  totalResults: number;
  searchType: string;
  /** Set when live search was not possible and the results are only links to search sites. */
  notice?: string;
}

const SEARCH_TYPES = ["paper", "author", "citation", "topic"];

export const maxDuration = 30;

export async function POST(req: NextRequest) {
  try {
    rateLimit(req);
    const body = await readJson(req, 10_000);
    const query = str(body.query, MAX_SEARCH_CHARS);
    if (!query) throw new ApiError(400, "Search query is required.");
    const searchType = SEARCH_TYPES.find((t) => t === body.searchType) ?? "paper";

    const apiKey = process.env.TAVILY_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        fallbackLinks(query, searchType, "Live search is not set up on this server.")
      );
    }

    // Build an academic-focused search query
    const academicQuery = buildAcademicQuery(query, searchType);

    const failed = () =>
      NextResponse.json(fallbackLinks(query, searchType, "Live search is unavailable right now."));
    const tavilyRes = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({
        query: academicQuery,
        search_depth: "advanced",
        include_domains: [
          "scholar.google.com",
          "arxiv.org",
          "semanticscholar.org",
          "researchgate.net",
          "pubmed.ncbi.nlm.nih.gov",
          "acm.org",
          "ieee.org",
          "springer.com",
          "elsevier.com",
          "nature.com",
          "science.org",
          "wiley.com",
          "tandfonline.com",
          "ssrn.com",
          "jstor.org",
          "ncbi.nlm.nih.gov",
          "frontiersin.org",
          "mdpi.com",
          "dl.acm.org",
        ],
        max_results: 10,
        include_answer: false,
      }),
    }).catch((err) => {
      console.error("[search-references] Tavily request failed:", err);
      return null;
    });

    if (!tavilyRes?.ok) {
      if (tavilyRes) console.error("[search-references] Tavily error:", tavilyRes.status, await tavilyRes.text());
      return failed();
    }

    const data = await tavilyRes.json();
    const results: SearchResult[] = objects(data.results)
      // Only web links: these become hrefs, and "javascript:" would run in the page.
      .filter((r) => /^https?:\/\//i.test(str(r.url, 2_000)))
      .map((r, i) => ({
        title: str(r.title, 300) || "Untitled",
        url: str(r.url, 2_000),
        snippet: str(r.content, 400),
        publishedDate: str(r.published_date, 40) || undefined,
        source: extractDomain(str(r.url, 2_000)),
        relevanceScore: typeof r.score === "number" ? r.score : 1 - i * 0.05,
      }));

    const response: SearchResponse = {
      query,
      results,
      totalResults: results.length,
      searchType,
    };

    return NextResponse.json(response);
  } catch (err) {
    return errorResponse("search-references", err);
  }
}

function buildAcademicQuery(query: string, type: string): string {
  switch (type) {
    case "author":    return `${query} researcher academic publications papers`;
    case "topic":     return `${query} research survey review academic paper`;
    case "citation":  return `"${query}" cite reference academic paper`;
    default:          return `${query} academic paper research study`;
  }
}

function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace("www.", "");
  } catch {
    return url;
  }
}

function fallbackLinks(query: string, searchType: string, reason: string): SearchResponse {
  const q = encodeURIComponent(query);
  const results: SearchResult[] = [
    {
      title: "Search arXiv",
      url: `https://arxiv.org/search/?searchtype=all&query=${q}`,
      snippet: "Open-access papers in physics, mathematics, computer science and more.",
      source: "arxiv.org",
      relevanceScore: 0,
    },
    {
      title: "Search Semantic Scholar",
      url: `https://www.semanticscholar.org/search?q=${q}&sort=relevance`,
      snippet: "Academic papers across all fields, with citations and related work.",
      source: "semanticscholar.org",
      relevanceScore: 0,
    },
  ];
  return {
    query,
    searchType,
    totalResults: results.length,
    results,
    notice: `${reason} These links run your search on the site itself.`,
  };
}
