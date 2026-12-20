import { getLocale } from "next-intl/server";
import NextLink from "next/link";
import type { Card } from "@/lib/cms/cards";
import { toUrl } from "@/lib/cms/paths";
import { formatDate } from "@/lib/i18n/dates";
import { Cover } from "./cover";

// One post (or page, or collection entry) as a card: its cover, a meta line (category, date), the title
// as the card's one link (its ::after covers the card, so the whole card is clickable while screen readers
// hear one link), the description. Every card has the same size, in a grid or alone.
export async function PostCard({
  card,
  headingLevel = 2,
  lead = false,
  frame = false,
}: {
  card: Card;
  /** draw the image frame even without an image, so a grid's cards line up */
  frame?: boolean;
  headingLevel?: 2 | 3;
  /** the first image of the page: preloaded */
  lead?: boolean;
}) {
  const locale = await getLocale();
  const Heading = `h${headingLevel}` as const;
  const meta = [card.postTitle ?? card.category?.title, card.date && formatDate(card.date, locale)].filter(
    Boolean,
  );
  return (
    <article className="group relative flex flex-col gap-4">
      {(card.image || frame) && (
        <Cover
          row={card.image}
          alt={card.imageAlt}
          lead={lead}
          sizes="(min-width: 64rem) 30vw, (min-width: 40rem) 45vw, 100vw"
        />
      )}
      <div className="flex flex-col gap-2">
        {meta.length > 0 && (
          <p className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
            {meta.map((m, i) => (
              <span key={i}>{m}</span>
            ))}
          </p>
        )}
        <Heading className="text-lg leading-snug font-semibold tracking-tight text-balance">
          <NextLink
            href={toUrl(card.path)}
            className="transition-colors duration-(--duration-fast) group-hover:text-signal after:absolute after:inset-0"
          >
            {card.title}
          </NextLink>
        </Heading>
        {card.description && <p className="line-clamp-3 text-muted-foreground">{card.description}</p>}
      </div>
    </article>
  );
}
