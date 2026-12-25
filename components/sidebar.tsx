"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Upload,
  GitCompareArrows,
  Search,
  Sparkles,
  FlaskConical,
} from "lucide-react";
import { cn } from "@/lib/utils";

const nav = [
  { href: "/",          label: "Dashboard",       icon: LayoutDashboard, desc: "All papers" },
  { href: "/upload",    label: "Upload Paper",     icon: Upload,          desc: "Add new PDF" },
  { href: "/search",    label: "Search References",icon: Search,          desc: "Web search" },
  { href: "/compare",   label: "Compare Papers",   icon: GitCompareArrows,desc: "Side-by-side" },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside
      className="w-full md:w-60 md:h-screen flex flex-row md:flex-col items-center md:items-stretch sticky top-0 z-30 flex-shrink-0"
      style={{
        background: "linear-gradient(180deg, #07091a 0%, #04080f 100%)",
        border: "solid rgba(255,255,255,0.05)",
        borderWidth: "0 1px 1px 0",
      }}
    >
      {/* Brand */}
      <div className="px-4 py-3 md:px-5 md:pt-6 md:pb-5 md:border-b border-white/5">
        <div className="flex items-center gap-3">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{ background: "linear-gradient(135deg, #c9a227, #7a5a0e)" }}
          >
            <FlaskConical className="w-5 h-5 text-white" />
          </div>
          <div className="hidden min-[360px]:block">
            <p className="font-bold text-white text-[15px] leading-none tracking-tight">ThesisLens</p>
            <p className="hidden md:block text-[11px] mt-0.5" style={{ color: "#c9a227", opacity: 0.8 }}>Academic AI Explorer</p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav aria-label="Main" className="flex-1 flex justify-end gap-1 px-2 py-2 md:block md:px-3 md:py-4 md:space-y-1">
        <p className="hidden md:block text-[10px] font-semibold uppercase tracking-widest px-2 mb-3" style={{ color: "#334155" }}>
          Navigation
        </p>
        {nav.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-label={item.label}
              aria-current={active ? "page" : undefined}
              className={cn("nav-link", active && "nav-link-active")}
            >
              <item.icon className="w-4 h-4 flex-shrink-0" />
              <div className="hidden md:block min-w-0">
                <p className="text-sm font-medium leading-none truncate">{item.label}</p>
                <p className="text-[11px] mt-0.5 opacity-60 leading-none">{item.desc}</p>
              </div>
            </Link>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="hidden md:block px-4 py-4" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
        <div
          className="rounded-xl p-3"
          style={{ background: "rgba(201,162,39,0.06)", border: "1px solid rgba(201,162,39,0.1)" }}
        >
          <div className="flex items-center gap-2 mb-1">
            <Sparkles className="w-3.5 h-3.5" style={{ color: "#c9a227" }} />
            <span className="text-[11px] font-semibold" style={{ color: "#c9a227" }}>Powered by Groq</span>
          </div>
          <p className="text-[10px] leading-relaxed" style={{ color: "#475569" }}>
            Answers are AI-generated. Check them against the paper.
          </p>
        </div>
      </div>
    </aside>
  );
}
