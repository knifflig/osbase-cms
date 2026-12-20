"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";

// An error while rendering a page. A client component, so its strings come from the "Error" messages
// that the root layout passes to NextIntlClientProvider (the only messages sent to the browser).
export default function PageError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("Error");
  useEffect(() => console.error(error), [error]);
  return (
    <div className="page-grid gap-y-6 py-(--space-section)" role="alert">
      <h1 className="text-display font-semibold lg:col-span-8">{t("title")}</h1>
      <p className="text-lg text-muted-foreground lg:col-span-6">{t("text")}</p>
      <button
        type="button"
        onClick={reset}
        className="justify-self-start font-medium underline hover:text-signal"
      >
        {t("retry")}
      </button>
    </div>
  );
}
