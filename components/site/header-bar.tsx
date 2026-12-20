"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

// The header's row. It watches whether the main menu fits its slot ([data-nav-slot]): when the items are
// wider than the room beside the title and the controls (a long CMS menu, a narrow window), it sets
// data-collapsed, which hides the items and shows the menu button instead (components/site-header.tsx).
// The slot keeps its place while hidden, so the check does not flip back and forth. Without JavaScript the
// slot scrolls sideways and the page does not.
export function HeaderBar({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  useLayoutEffect(() => {
    const slot = ref.current?.querySelector<HTMLElement>("[data-nav-slot]");
    if (!slot) return;
    const check = () => setCollapsed(slot.scrollWidth > slot.clientWidth + 1);
    // the slot's width (the window) and the menu's (its items stream in inside Suspense; web fonts load)
    const resized = new ResizeObserver(check);
    const watch = () => [slot, ...slot.children].forEach((el) => resized.observe(el));
    const changed = new MutationObserver(() => {
      watch();
      check();
    });
    changed.observe(slot, { childList: true, subtree: true });
    watch();
    check();
    let live = true;
    void document.fonts.ready.then(() => live && check());
    return () => {
      live = false;
      resized.disconnect();
      changed.disconnect();
    };
  }, []);
  return (
    <div ref={ref} data-collapsed={collapsed ? "" : undefined} className={className}>
      {children}
    </div>
  );
}
