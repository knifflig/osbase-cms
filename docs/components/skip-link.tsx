import { getTranslations } from "next-intl/server";

// First focusable element: jumps past the header to <main id="content"> (WCAG 2.4.1). Off-screen until
// focused; it moves in without changing size, so nothing around it shifts.
export async function SkipLink() {
  const t = await getTranslations("Shell");
  return (
    <a
      href="#content"
      className="absolute start-4 top-4 z-50 -translate-y-[200%] rounded-md bg-background px-3 py-2 focus:translate-y-0"
    >
      {t("skipToContent")}
    </a>
  );
}
