import { getTranslations } from "next-intl/server";
import { siteBanner } from "@/flags";
import { getFlag } from "@/lib/flags/get";

const styles = {
  info: "bg-sky-100 text-sky-950 dark:bg-sky-950 dark:text-sky-100",
  warning: "bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100",
};

export async function Banner() {
  const variant = await getFlag(siteBanner);
  if (variant === "off") return null;
  const t = await getTranslations("Banner");
  return (
    <div role="status" data-banner={variant} className={`px-6 py-2 text-center text-sm ${styles[variant]}`}>
      {t(variant)}
    </div>
  );
}
