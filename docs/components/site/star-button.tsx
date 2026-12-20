import { getLocale, getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { templateStars } from "@/lib/github/cached";
import { TEMPLATE_URL } from "@/lib/github/stars";
import { cn } from "@/lib/utils";
import { GitHubIcon } from "./github-icon";

// The template's link (ReUI "Button Star Count", @reui/c-button-38, as a link): the GitHub mark, "Star",
// and the repository's star count after a hairline. It always points at the obase-cms-starter template,
// also on sites built from it (flag `template-link`). The count is read on the server
// (lib/github/stars.ts); without it, the button shows no number.
export async function StarButton() {
  const [t, locale, stars] = await Promise.all([getTranslations("Shell"), getLocale(), templateStars()]);
  return (
    <a
      href={TEMPLATE_URL}
      className={cn(buttonVariants({ variant: "outline", size: "sm" }), stars !== null && "pe-0")}
    >
      <GitHubIcon className="size-3.5" />
      {t("star")}
      <span className="sr-only"> {t("templateOnGitHub")}</span>
      {stars !== null && (
        <span className="relative ms-1 px-2 text-xs font-medium text-muted-foreground tabular-nums before:absolute before:inset-y-0 before:start-0 before:w-px before:bg-border">
          {new Intl.NumberFormat(locale, { notation: "compact" }).format(stars)}
        </span>
      )}
    </a>
  );
}
