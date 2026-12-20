import { defineRouting } from "next-intl/routing";
import { defaultLocale, locales } from "./site-languages";

// Every language is prefixed, in both site modes: a static export has no proxy, so next-intl's routing
// runs without one (no language detection, no cookie). See docs/architecture.md.
export const routing = defineRouting({
  locales,
  defaultLocale,
  localePrefix: "always",
  localeDetection: false,
  localeCookie: false,
});
