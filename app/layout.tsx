import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";
import { Sidebar } from "@/components/sidebar";

export const metadata: Metadata = {
  title: "ThesisLens — AI-Powered Academic Research Explorer",
  description:
    "Upload academic PDFs and get AI-powered simplified summaries, citation-aware chat, viva preparation, reference web search, and paper comparison — powered by Groq LLM.",
  keywords: ["research", "AI", "PDF", "thesis", "academic", "paper", "Groq", "RAG", "references"],
  openGraph: {
    title: "ThesisLens — AI Academic Research Explorer",
    description: "AI-powered research paper analysis and academic reference search",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font -- the root layout covers every page */}
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&family=Playfair+Display:ital,wght@0,600;0,700;1,600&family=JetBrains+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <div
          className="flex flex-col md:flex-row"
          style={{
            minHeight: "100vh",
            backgroundColor: "#04080f",
            backgroundImage:
              "radial-gradient(ellipse 100% 60% at 50% -10%, rgba(201,162,39,0.07), transparent), radial-gradient(ellipse 60% 40% at 100% 100%, rgba(20,184,166,0.05), transparent)",
          }}
        >
        <Providers>
          <Sidebar />
          <main style={{ flex: 1, minWidth: 0, overflowY: "auto" }}>
            {children}
          </main>
        </Providers>
        </div>
      </body>
    </html>
  );
}
