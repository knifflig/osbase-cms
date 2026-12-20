import type { ReactNode } from "react";
import { FitDescription, FitTitle } from "@/components/site/fit-text";

// The title block of a page on the page grid, in the content column every page shares (from lg up,
// columns 3–12; the first two hold a post's facts and a page's contents): the title at display size on
// homes and at page size elsewhere, the description below it at a reading measure. Both keep a fixed
// space (fit-text.tsx), so the body starts at the same height whatever their length, about a third
// down a 16:9 screen. A post lays out its own header (components/cms/entry-view.tsx), with its facts in
// the side column.
export function PageHeader({
  title,
  description,
  size = "page",
  children,
}: {
  title: string | null;
  description?: string | null;
  size?: "display" | "page";
  /** above the title, in the content column (an author's picture) */
  children?: ReactNode;
}) {
  return (
    <header className="page-grid gap-y-6 pt-[calc(var(--space-section)*0.5)] pb-[calc(var(--space-section)*0.375)]">
      {children && <div className="lg:col-start-3 lg:col-end-13">{children}</div>}
      <FitTitle text={title ?? ""} size={size} className="lg:col-start-3 lg:col-end-12" />
      <FitDescription text={description} className="lg:col-start-3 lg:col-end-10" />
    </header>
  );
}
