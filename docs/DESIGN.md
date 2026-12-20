---
name: osBase CMS
description: The plugin's own documentation and news, set in the osBase CMS brand kit's paper and ink.
colors:
  ink: "#202938"
  paper: "#faf9f5"
  oat: "#e7dece"
  orange: "#fa7416"
  rust: "#a63d12"
  light-orange: "#ffaa71"
  ink-muted: "#5b6270"
  ink-muted-dark: "#b9bdc6"
  raised: "#f3f0e8"
  raised-dark: "#2a3445"
  rule-dark: "#485466"
  popover-dark: "#262f3f"
  destructive: "oklch(0.55 0.22 27)"
  destructive-dark: "oklch(0.7 0.19 22)"
typography:
  display:
    fontFamily: "Lora Variable, Georgia, ui-serif, serif"
    fontSize: "clamp(2.5rem, 1.7rem + 3.5vw, 5rem)"
    fontWeight: 700
    lineHeight: 1.08
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Lora Variable, Georgia, ui-serif, serif"
    fontSize: "clamp(1.75rem, 1.52rem + 1.02vw, 2.5rem)"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Lora Variable, Georgia, ui-serif, serif"
    fontSize: "clamp(1.75rem, 1.52rem + 1.02vw, 2.5rem)"
    fontWeight: 700
    letterSpacing: "-0.01em"
  prose-h2:
    fontFamily: "Lora Variable, Georgia, ui-serif, serif"
    fontSize: "clamp(1.375rem, 1.25rem + 0.56vw, 1.75rem)"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.01em"
  card-title:
    fontFamily: "Lora Variable, Georgia, ui-serif, serif"
    fontSize: "clamp(1.1875rem, 1.12rem + 0.3vw, 1.375rem)"
    fontWeight: 700
    lineHeight: 1.375
    letterSpacing: "-0.01em"
  lede:
    fontFamily: "DM Sans Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(1.1875rem, 1.12rem + 0.3vw, 1.375rem)"
    fontWeight: 400
    lineHeight: 1.35
  body:
    fontFamily: "DM Sans Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "DM Sans Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(0.875rem, 0.85rem + 0.1vw, 0.9375rem)"
    fontWeight: 400
  code:
    fontFamily: "JetBrains Mono Variable, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "0.875em"
    fontWeight: 400
    lineHeight: 1.6
rounded:
  sm: "0.225rem"
  md: "0.3rem"
  lg: "0.375rem"
  full: "9999px"
spacing:
  gutter: "clamp(1rem, 0.4rem + 2.7vw, 3rem)"
  grid-gap: "clamp(1rem, 0.8rem + 0.9vw, 1.5rem)"
  section: "clamp(3rem, 2rem + 4.4vw, 6rem)"
  title: "2.5rem"
  header-height: "4.5rem"
  measure: "68ch"
  page-width: "90rem"
components:
  header-bar:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    height: "{spacing.header-height}"
  wordmark:
    width: "198px"
    height: "39px"
  nav-item:
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    height: "2.25rem"
    padding: "0 0.625rem"
  nav-item-hover:
    textColor: "{colors.rust}"
  hero-step-link:
    textColor: "{colors.rust}"
  hero-step-link-hover:
    textColor: "{colors.ink}"
  brand-art-back:
    backgroundColor: "{colors.oat}"
  brand-art-front:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.orange}"
  callout:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "1rem 1.25rem"
  card-image-well:
    backgroundColor: "{colors.raised}"
    rounded: "{rounded.lg}"
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.lg}"
    height: "2rem"
    padding: "0 0.625rem"
---

# Design System: osBase CMS

## Overview

**Creative North Star: "Paper and Ink"**

The site of osBase CMS is a calm editorial page: ink on warm paper, oat hairlines where other sites draw boxes, rust for every link and for the place the reader is, and Lora titles over DM Sans text. It is the brand kit made into a reading site, and it is written and published with the plugin it documents, so it has to look like a site a writer would want for their own notes.

It refuses the generic docs-portal look: no dark sidebar chrome, no coloured callout bars, no gradient hero, no label stacked above the heading. The one moment of display is the home page's opening, taken from the kit's sketch: the tagline set large in Lora on the left, a one-line lede, the first steps as rust arrow links, and on the right the orange "o" on a tilted ink card over an oat card. Everywhere else the page stays quiet so the docs can be read.

The dark theme turns the page over rather than inventing a second palette: ink becomes the ground, paper the text, light orange the links.

**Key Characteristics:**

- Every colour is a `light-dark()` pair in `app/globals.css`; the page follows the system scheme and the theme toggle pins one side with `data-theme` on `<html>`.
- Two faces from the kit: Lora 700 for h1 to h4, DM Sans for everything else; JetBrains Mono only inside code.
- Body text at 17px, line height 1.6, at most 68 characters a line.
- A 12-column page grid inside 90rem; titles and reading text start at column 3 from `lg` up.
- Oat hairlines and one raised tone; only floating layers and the home artwork cast a shadow.

## Colors

The brand kit's five colours, used by role: ink and paper carry the page, oat draws the lines, rust says "link" and "here", and orange belongs to the mark.

### Primary

- **Rust** (#A63D12; dark theme: **Light Orange** #FFAA71), the token `--signal`: text links (`--link`, prose links at 45% underline), the home's step links, the current item (the header's 2px bar, the book sidebar's current page, the category tab's and contents list's markers), nav and card-title hover, keyboard focus (`--focus`, `--ring`), the caret and form accents, footnote references. A 22% mix of it tints `::selection`. 6.0:1 on paper, 7.8:1 on ink.

### Secondary

- **Mark Orange** (#FA7416): the lowercase "o" of the mark, in the wordmark, the favicon and the home artwork. A 22% mix with paper (35% with ink in dark) is the `==highlight==` background, behind ink text.

### Neutral

- **Ink** (#202938): all text and headings in light, the ground in dark, the front card of the home artwork, the fill of primary buttons.
- **Paper** (#FAF9F5): the ground in light (page, header bar, cards), the text in dark.
- **Oat** (#E7DECE; dark: #485466), the token `--rule`: every hairline, border and input outline, and the back card of the home artwork.
- **Muted Ink** (#5B6270; dark: #B9BDC6), the token `--ink-muted`: ledes and descriptions, meta lines, sidebar and contents entries at rest, footer links, the plugin version. 5.8:1 on paper, 7.8:1 on ink.
- **Raised** (#F3F0E8; dark: #2A3445): the one raised step: inline code and code blocks, callouts, empty image wells, hover fills (`--secondary`, `--muted`, `--accent`).
- **Popover** (paper; dark: #262F3F): menus, sheets and dialogs.
- **Destructive** (oklch(0.55 0.22 27) / oklch(0.7 0.19 22)): errors inside shadcn primitives only.

### Named Rules

**The Mark-Only Orange Rule.** Orange (#FA7416) appears in the mark, the home artwork and the highlight mix, nowhere else. At 2.6:1 on paper it never carries text and is never a button or a link colour.

**The One Rust Rule.** Rust marks links, the current item, hover and focus. It is never a solid fill behind text; the selection tint is its only tinted surface.

**The Mapped Names Rule.** shadcn's names (`--background`, `--primary`, `--muted`, ...) point at the brand tokens (`--brand-*`, `--ground`, `--ink`, `--signal`, `--rule`, `--raised`). Restyle the brand tokens; change a shadcn name only to give it another role.

## Typography

**Display font:** Lora Variable (`@fontsource-variable/lora`, self-hosted), falling back to Georgia and `ui-serif`. A bookish serif that makes every title read as writing, not interface.

**Body font:** DM Sans Variable (`@fontsource-variable/dm-sans`, self-hosted), falling back to `ui-sans-serif, system-ui`. Plain, open, legible at 17px for long reading and for navigation.

**Code font:** JetBrains Mono Variable, for inline code and code blocks only.

The base layer sets h1 to h4 in Lora 700 with `text-wrap: balance`; paragraphs use `text-wrap: pretty`. Tailwind's `font-medium` is remapped to 400 and `font-semibold` to 700 (and the prose's own weights follow), so the kit's two weights (400 and 700) are the whole palette. `font-size-adjust: from-font` keeps the fallbacks close in size.

### Hierarchy

The fluid scale `--step--1` to `--step-5` (growing between 360 and 1440px, with `--step-0` fixed at 17px) is mapped onto Tailwind's `text-sm` to `text-3xl` and `text-display`.

- **Display** (Lora 700, `--step-5`, line height 1.08, -0.02em): the home hero's tagline, and a language home's title (`PageHeader` at `size="display"`), which shrinks within a box of two rows of `--step-3`.
- **Headline** (Lora 700, `--step-3`, line height 1.15, -0.01em): post, page, book page and overview titles (`FitTitle`), in a box of two rows of `--step-1`, shrinking to `--step-1` when long.
- **Title** (Lora 700, `--step-3`, -0.01em): section headings below a body ("Keep reading", "Latest").
- **Prose h2 / h3** (Lora 700, `--step-2` / `--step-1`, line height 1.25 / 1.3): headings inside markdown bodies.
- **Card title** (Lora 700, `--step-1`, line height 1.375): post cards.
- **Lede** (DM Sans 400, `--step-1`, muted ink, line height 1.35): the description under a title (`FitDescription`) in a box of three rows of `--step--1`; on the home hero, ink at `--step-1` below the tagline.
- **Body** (DM Sans 400, 17px, line height 1.6, at most `--measure`).
- **Label** (DM Sans 400, `--step--1`): meta lines, sidebars, contents lists, tabs, the footer.

### Named Rules

**The Two Faces Rule.** Titles are Lora 700, everything a reader reads or clicks is DM Sans. No third face, no weights outside 400 and 700.

**The Measure Rule.** Running text, ledes and descriptions never exceed `--measure` (68ch).

**The Fixed Title Space Rule.** A title and a description each get a box of their own, whatever the text's length and whether it is there at all, so the body starts at the same height on every page of a kind. A text starts as one row at full size and shrinks to fill two rows, then three, in the same box (`fit-rows`, estimated from the text's length and its container's width). A title's box holds two rows of its smallest size; a title too long even for that takes more room and is never cut. A description's box holds three rows of label text; past them it is cut with an ellipsis.

## Layout

- **Page grid** (`page-grid`): 12 equal columns, `--grid-gap` between them, `--gutter` at the sides, at most `--width-page` (90rem). A child spans all 12 until it sets a span. `page-width` gives the same width without the grid.
- **Breakpoints:** Tailwind's defaults (`sm` 40rem, `md` 48rem, `lg` 64rem, `xl` 80rem); grid placements apply from `lg`, below it everything stacks.
- **Header:** sticky, `--header-height` (4.5rem: the 39px wordmark with 12px free space and a little air); `scroll-padding-top` keeps anchors clear of it.
- **Title block:** `--space-title` (2.5rem) above a page's title; a book page's breadcrumbs row sits inside that space so every title starts at the same height; 0.5rem to the description's box.
- **Content column:** from `lg`, titles, ledes and bodies start at column 3; reading text stops at column 9, card grids and sections run to 12. Columns 1 and 2 hold only a post's facts, a page's contents or a book's tree.
- **Post:** facts and the sticky "On this page" in columns 1 and 2 beside the title, lede, lead image (16:9, 2:1 from `lg`) and body; below `lg` the facts follow the lede and the contents fold into a disclosure.
- **Book page (the docs):** the book's page tree in a sticky sidebar (columns 1 to 3, 1 to 2 from `xl`), the article on 4 to 12 (3 to 9 from `xl`), "On this page" on 11 and 12 from `xl`; below, both fold into disclosures.
- **Home hero:** the text on columns 1 to 7, the artwork on 8 to 12 aligned to the end (at most 26rem wide); below `lg` the artwork follows the text, centred, at 13rem (16rem from `sm`). Top padding `clamp(2.5rem, 1.5rem + 4vw, 6rem)`, `--space-section` below.
- **Rhythm:** `--space-section` between major blocks and above the footer; a hairline and 3rem before a section heading.

**The Shared Columns Rule.** Titles, ledes and bodies start on the same grid line on every page; the home hero is the one composition that starts at column 1.

## Elevation & Depth

The page is flat paper. Separation comes from 1px oat hairlines (`--hairline` of `--rule`) and the one raised tone.

**Shadow Vocabulary:**

- `--shadow-float` (`0 8px 24px -6px oklch(0 0 0 / 18%), 0 2px 6px -2px oklch(0 0 0 / 10%)`): floating layers (the navigation menu panel, dropdowns, the mobile sheet, dialogs). The shadcn primitives still use their own Tailwind shadows with a `ring-foreground/10` edge.
- Artwork shadow (`0 18px 40px -18px oklch(0.2 0.03 260 / 45%)`): the ink card of the home artwork only, so it lifts off the oat card like paper on a desk.

**The Hairline Rule.** Where another site draws a box or a shadow, this one draws a 1px oat rule: under the header, above the footer, under the category tabs, around disclosures, beside nested sidebar entries, above the pager and the author box.

## Shapes

- **Radius** (`--radius`, 0.375rem): one base value; `rounded-sm` to `rounded-4xl` are multiples of it. Images, covers, code blocks, callouts and buttons use `rounded-lg`; inline code `rounded-sm`.
- **Round:** author pictures (`rounded-full`).
- **Square:** the two cards of the home artwork have no radius; they read as sheets of paper, not UI.
- **Frames:** card covers 3:2, lead images 16:9 (2:1 from `lg`); an empty frame stays a raised well so grids line up.
- **Lines:** 1px oat everywhere; the only thicker lines are the 2px rust bar of the current nav item and the current category tab, and the 2px underline of the home's step links.

## Components

### Header bar

Quiet, sticky, on paper with an oat hairline below. The wordmark at 198 × 39px links the home page and is named "osBase CMS"; when the CMS logo is the kit's `wordmark.svg`, the dark theme swaps in the kit's `wordmark-dark.svg`. The main menu sits at the end of the bar, then the languages and the theme toggle. Below `lg`, or whenever the menu does not fit, a menu button opens the whole menu in a sheet.

- **Nav item:** ReUI's navigation menu in the trigger style, ink at body size and weight 400, 2.25rem tall; hover and an open panel turn it rust, with no fill. The item of the current section (its page and every page below it) gets a 2px rust bar on the header's bottom edge, just above the hairline (`aria-current` "page" on its own page, "true" below it).
- **Submenu:** a 20rem panel listing the parent item first, then its children.
- **Link to another site:** ends in Lucide's `arrow-up-right` at 0.9em, opens in a new tab, and screen readers hear that after the label.

### Home hero (signature)

The kit's sketch as a page opening. The page's title is the display heading, its description the lede (`--step-1`, at `--measure`), and the first steps (the children of the header menu's first item with children, from the CMS) a list of rust links at `--step-2` with a 2px underline at 0.3em offset and an arrow; hover turns the link ink and moves the arrow 0.25rem forward. Nothing sits above the heading.

- **Artwork:** decorative (`aria-hidden`), 5:6. An oat card turned -5deg behind an ink card turned 4deg, the orange "o" centred on it at 68% of its width. In the dark theme the cards are the dark rule (#485466) and dark raised (#2A3445) tones. On load the cards settle into their turn once (900ms `--ease-out`, the front card 80ms later and rising 1.5rem); with reduced motion they simply stand turned.

### Footer

One quiet bar above an oat hairline, label size: the claim "Independent community plugin" (linking the home page, rust on hover), the CMS's footer menu as muted links that turn ink on hover, then at the end the plugin's version in muted tabular figures, the site's links elsewhere as 2rem icon links, and the flagged developer aids and star button. It wraps on narrow screens.

### Docs sidebar

The book's page tree at label size: the book's start page in 700 heads it, pages below in muted ink with nested levels on a start-side hairline; the current page is rust and 700 with `aria-current="page"`.

### Contents lists

"On this page" is a list on a start-side hairline; the section in view gets a rust start border and ink text, h3 entries indent further.

### Post card

Not a box: a cover frame (raised when empty), a muted meta line of real data (category or book, date), the Lora title, and up to three lines of muted description. The title link's `::after` covers the card, so the whole card is one link; hover turns the title rust.

### Category tabs

Plain links on a hairline, label size, muted; the current tab is ink with a 2px rust bottom border over the hairline. They scroll sideways on narrow screens.

### Callout

An Obsidian callout is a raised box on an oat hairline, `rounded-lg`, 1rem / 1.25rem padding; its title is 700. Foldable callouts are `<details>`.

### Code block

Shiki with both themes following the colour scheme, 1rem / 1.25rem padding, `rounded-lg`, a hairline in prose; a copy button appears on hover and focus.

### Buttons

shadcn base-nova: `default` is an ink fill with paper text, `outline` a paper fill on a hairline that turns raised on hover; `rounded-lg`, label size; `active` nudges down 1px, disabled is 50% opacity.

### Focus

One unlayered rule: a 2px solid `--focus` (rust, light orange in dark) outline at 2px offset on every focusable element, replacing the shadcn rings; elements focused only by script (`tabindex="-1"` without a widget role) get none.

## Do's and Don'ts

### Do:

- **Do** restyle through the tokens in `app/globals.css` first (`--brand-*`, `--font-*`, `--step-*`, `--radius`, `--measure`, the grid widths); components read names, never values.
- **Do** give every new colour a `light-dark()` pair and map shadcn's names onto it.
- **Do** set titles (h1 to h4) in Lora 700 and everything else in DM Sans 400 or 700.
- **Do** keep body text at 17px with line height 1.6 and cap running text at `--measure` (68ch).
- **Do** mark the current item with rust (text, a 2px bar or border, or a 1px start border) and `aria-current`.
- **Do** separate blocks with a 1px oat hairline and `--space-section`.
- **Do** keep transitions to colour, opacity and small transforms at `--duration-fast` (120ms) or `--duration-base` (220ms) on `--ease-out`; reduced motion turns them off.
- **Do** name the wordmark's link "osBase CMS" and show it at 198 × 39px with its dark twin in the dark theme.

### Don't:

- **Don't** use orange (#FA7416) for text, links, buttons or any surface outside the mark and the home artwork.
- **Don't** put a label, kicker or eyebrow above the home heading or a post title; the user decided the home heading stands alone, and a card's meta line carries only real data.
- **Don't** use rust as a fill behind text or as a button background.
- **Don't** give callouts a coloured side bar; a callout is a raised box on a hairline. (Blockquotes keep the typography plugin's start border in oat.)
- **Don't** wrap cards or sections in bordered boxes or give them shadows; only floating layers and the home artwork cast one.
- **Don't** centre page titles or set a title over a cover image.
- **Don't** add a third typeface or a weight between 400 and 700.
