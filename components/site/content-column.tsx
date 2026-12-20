import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// The content column every page shares, on the page grid: full width on small screens, columns 3–12 from
// lg up (the first two hold a post's facts and a page's contents), so text starts at the same place on
// every page. For card grids, tabs and sections below a page's title; reading text stops at column 9.
export function ContentColumn({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className="page-grid">
      <div className={cn("min-w-0 lg:col-start-3 lg:col-end-13", className)}>{children}</div>
    </div>
  );
}
