import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ConnectionStatus } from "@/components/connection-status";
import { localePath } from "@/lib/i18n/paths";
import { withBase } from "@/lib/site/base-path";
import { routing } from "@/i18n/routing";

// A developer page outside the language tree (/status/), in the default language.
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Status");
  return { title: t("title"), robots: { index: false } };
}

export default async function StatusPage() {
  const t = await getTranslations();
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-6 py-10 wrap-anywhere">
      <h1 className="text-3xl font-semibold tracking-tight">{t("Status.title")}</h1>
      <p>{process.env.SITE_MODE === "server" ? t("Status.server") : t("Status.static")}</p>
      <Suspense fallback={<p>{t("Connection.checking")}</p>}>
        <ConnectionStatus detailed />
      </Suspense>
      <p>
        <a href={withBase(localePath(routing.defaultLocale))} className="underline">
          {t("Status.back")}
        </a>
      </p>
    </main>
  );
}
