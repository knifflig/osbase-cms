"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import type { ReactNode } from "react";

// The colour scheme (next-themes, shadcn's dark-mode guide for Next.js). Without a choice the page follows
// the system: next-themes sets <html data-theme> to the system's side before the first paint, and without
// JavaScript nothing is set and the CSS follows the system on its own (app/globals.css). localStorage
// ("theme") is written only when the visitor uses the theme toggle.
export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <NextThemesProvider
      attribute="data-theme"
      storageKey="theme"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      {children}
    </NextThemesProvider>
  );
}
