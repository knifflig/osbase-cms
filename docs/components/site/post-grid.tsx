import { getTranslations } from "next-intl/server";
import type { Card } from "@/lib/cms/cards";
import { PostCard } from "./post-card";
import { ShowMore } from "./show-more";

const grid = "grid gap-x-(--grid-gap) gap-y-12 sm:grid-cols-2 lg:grid-cols-3";

// Cards in a grid of 1, 2 or 3 columns, each one column wide however few there are. With `step`, the grid
// shows that many and a "Show more" button; with `lead`, the first card's image is preloaded.
export async function PostGrid({
  cards,
  step,
  headingLevel = 2,
  lead = false,
}: {
  cards: Card[];
  step?: number;
  headingLevel?: 2 | 3;
  lead?: boolean;
}) {
  if (!cards.length) return null;
  // when some cards have an image, the others get an empty frame, so titles line up across a row
  const frame = cards.some((c) => c.image);
  const items = cards.map((c, i) => (
    <PostCard key={c.path} card={c} headingLevel={headingLevel} frame={frame} lead={lead && i === 0} />
  ));
  if (step && cards.length > step) {
    const t = await getTranslations("Listing");
    return (
      <ShowMore step={step} label={t("showMore")} className={grid}>
        {items}
      </ShowMore>
    );
  }
  return (
    <ul className={grid}>
      {items.map((item, i) => (
        <li key={cards[i].path}>{item}</li>
      ))}
    </ul>
  );
}
