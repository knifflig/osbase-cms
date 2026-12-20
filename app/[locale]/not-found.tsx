import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

// notFound() inside a language: shown in the site shell, in that language.
export default async function NotFound() {
  const t = await getTranslations("NotFound");
  return (
    <div className="page-grid gap-y-6 py-(--space-section)">
      <h1 className="text-display font-semibold lg:col-span-8">{t("title")}</h1>
      <p className="text-lg text-muted-foreground lg:col-span-6">{t("text")}</p>
      <p className="lg:col-span-6 lg:col-start-1">
        <Link href="/" className="font-medium underline hover:text-signal">
          {t("home")}
        </Link>
      </p>
    </div>
  );
}
