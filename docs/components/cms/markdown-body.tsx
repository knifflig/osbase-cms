import { getTranslations } from "next-intl/server";
import NextLink from "next/link";
import type { ComponentProps } from "react";
import { isOwnHost } from "@/lib/cms/media-url";
import type { LinkRow, MediaRow } from "@/lib/cms/types";
import { renderMarkdown } from "@/lib/markdown/render";
import { CodeBlock } from "@/components/site/code-block";
import { CmsMedia } from "./cms-media";

// An entry's body (Obsidian markdown) as the page's prose. Links to CMS pages are client-side
// navigations; embeds are CMS files; wide tables scroll inside a focusable region; code blocks get a
// copy button. Its look comes from the .prose rules in app/globals.css.
export async function MarkdownBody({
  body,
  links,
  media,
}: {
  body: string;
  links: LinkRow[];
  /** the entry's files by storage key (cms_resolve's media) */
  media: Map<string, MediaRow>;
}) {
  const t = await getTranslations();
  const content = await renderMarkdown(body, {
    links,
    labels: { footnotes: t("Markdown.footnotes"), backToContent: t("Markdown.backToContent") },
    components: {
      a: ({ href = "", children, ...props }: ComponentProps<"a">) => {
        if (href.startsWith("/"))
          return (
            <NextLink href={href} {...props}>
              {children}
            </NextLink>
          );
        const external = /^https?:/.test(href);
        return (
          <a href={href} {...props} {...(external && { rel: "noopener" })}>
            {children}
            {external && <span className="sr-only"> {t("Entry.external")}</span>}
          </a>
        );
      },
      // a markdown image from another host would make the reader's browser contact it: a link instead
      img: ({ src, alt = "" }: ComponentProps<"img">) =>
        typeof src === "string" && isOwnHost(src) ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={alt} loading="lazy" className="h-auto max-w-full rounded-lg" />
        ) : (
          <a href={typeof src === "string" ? src : undefined} rel="noopener">
            {t("Entry.imageUnavailable", { alt: alt || (typeof src === "string" ? src : "") })}
            <span className="sr-only"> {t("Entry.external")}</span>
          </a>
        ),
      pre: (props: ComponentProps<"pre">) => (
        <CodeBlock {...props} labels={{ copy: t("Markdown.copyCode"), copied: t("Markdown.copied") }} />
      ),
      table: (props: ComponentProps<"table">) => (
        <div className="overflow-x-auto" role="region" aria-label={t("Entry.table")} tabIndex={0}>
          <table {...props} />
        </div>
      ),
      // ![[file]] embeds, made by lib/markdown/obsidian.ts
      ["cms-media" as "span"]: ({ mediaKey, alt }: { mediaKey?: string; alt?: string }) => (
        <CmsMedia row={mediaKey ? media.get(mediaKey) : undefined} alt={alt} />
      ),
    } as never,
  });
  return <div className="prose">{content}</div>;
}
