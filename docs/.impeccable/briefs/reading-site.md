# Surface brief: the reading site (shell, pages, posts, books, overview)

Mode: Read. Build path: code. Chosen card: "Grid book", with the owner's steer: "make it more minimalistic and mix in something from the open blog" (OpenAI's blog, the quality bar in PRODUCT.md).

## Pins (from the owner's references, not re-rolled)

- **Post page** (openai.com/index/human-oversight-of-ai-research/): a meta line of date and category links above a large title, a narrow reading column, a sticky contents list in the side column from wide screens, boxed notes, figures, footnotes, "Keep reading" cards, and a footer of link groups.
- **Overview** (openai.com/news/safety-alignment/, next-blog-starter.vercel.app): title, category tabs that are pages of their own, a featured newest post, then a 3-column card grid (image, title, category, date), and "Show more".

## Direction contract

**THESIS:** A Swiss grid handbook pared down for reading: one sans on a quiet 12-column grid, flush-left titles at display size, everything aligned to the same columns. It refuses the blog default of a centred title over a cover image in a card-shaped page.

**OWN-WORLD:**

- **Ground and ink:** the osBase CMS brand kit: paper ground with ink text (dark: ink ground, paper text), oat hairlines.
- **Rust:** links, the current item and focus are rust (dark: light orange). It is never a fill; orange appears only in the mark.
- **Type:** Lora 700 for titles, DM Sans for all other text; a mono only for code. Tabular figures for dates and numbers.
- **Rules and shape:** hairline 1px rules where boxes and shadows would be; small radii on images and code.
- **Content:** numbers appear only in the contents list.

**STORY:** A reader lands on a post and sees where they stand: the side column names the post's date, category and authors and holds the contents list (no eyebrow above the title). They read a calm 65-70ch column, then go on through "Keep reading" or the next page of a book. On the overview they see the newest post first, then every post in a grid, filtered by category through tabs.

**FIRST VIEWPORT (post, 1440 px):**

- a 64px header bar on a hairline;
- below it, on 12 columns:
  - columns 1-2 hold the meta (date, reading time, authors) and the sticky contents list;
  - the title spans columns 3-11, flush left, at display size, with the lede below it on columns 3-9;
  - the body sits on columns 3-9;
  - asides (see also, linked here) sit on columns 10-12;
  - code and wide figures run to column 12.
- Below lg the side column folds into a disclosure above the body.

**FORM:** The "Grid book" card, position 1 of my grounded list (it was the pick card), steered toward minimal and toward OpenAI's blog; seed: 7ac2e13058c73af1.

**FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
