import { ArrowRightIcon } from "lucide-react";
import NextLink from "next/link";
import type { MenuItem } from "@/lib/cms/menu";

// The home page's opening, after the brand kit's sketch: the page's title as the large Lora heading, its
// description as the lede, the first steps as rust arrow links (the children of the header menu's first
// item with children, from the CMS), and beside them the mark, an orange "o" on a tilted ink card over an
// oat one. The artwork is decoration (aria-hidden); on phones it follows the text, smaller.
export function HomeHero({
  title,
  description,
  steps,
}: {
  title: string | null;
  description?: string | null;
  steps: MenuItem[];
}) {
  return (
    <header className="page-grid items-center gap-y-12 pt-[clamp(2.5rem,1.5rem+4vw,6rem)] pb-(--space-section)">
      <div className="lg:col-span-8">
        <h1 className="text-display font-bold text-balance">{title}</h1>
        {description && <p className="mt-6 max-w-(--measure) text-lg text-pretty">{description}</p>}
        {steps.length > 0 && (
          <ul className="mt-10 space-y-4">
            {steps.map((s) => (
              <li key={s.href}>
                <NextLink
                  href={s.href}
                  hrefLang={s.hrefLang}
                  className="group/step inline-flex items-center gap-2 text-xl font-semibold text-signal underline decoration-2 underline-offset-[0.3em] transition-colors duration-(--duration-fast) hover:text-foreground"
                >
                  {s.label}
                  <ArrowRightIcon
                    aria-hidden="true"
                    className="size-[1em] transition-transform duration-(--duration-base) ease-(--ease-out) group-hover/step:translate-x-1 rtl:-scale-x-100 rtl:group-hover/step:-translate-x-1"
                  />
                </NextLink>
              </li>
            ))}
          </ul>
        )}
      </div>
      <BrandArt className="w-full max-w-52 justify-self-center sm:max-w-64 lg:col-span-4 lg:col-start-9 lg:me-4 lg:max-w-[24rem] lg:justify-self-end" />
    </header>
  );
}

/** The mark on its two cards: oat behind, ink in front, each turned a little the other way. */
function BrandArt({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={className}>
      <div className="brand-art relative aspect-[5/6]">
        <div className="brand-art-back absolute inset-[4%_0_2%_6%] bg-(--brand-oat) dark:bg-rule" />
        <div className="brand-art-front absolute inset-[2%_4%_6%_4%] grid place-items-center bg-(--brand-ink) shadow-[0_18px_40px_-18px_oklch(0.2_0.03_260/45%)] dark:bg-raised">
          <svg viewBox="0 0 100 90" className="w-[68%]">
            <path
              fill="var(--brand-orange)"
              fillRule="evenodd"
              d="M58 0C22 0 0 26 0 57C0 77 16 90 42 90C78 90 100 64 100 33C100 13 84 0 58 0ZM60 8C79 8 61 82 40 82C21 82 39 8 60 8Z"
            />
          </svg>
        </div>
      </div>
    </div>
  );
}
