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
    <div className="space-y-4" role="alert">
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <p>{t("text")}</p>
      <button type="button" onClick={reset} className="underline">
        {t("retry")}
      </button>
    </div>
  );
}
