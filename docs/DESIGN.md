---
name: obase CMS starter
description: A neutral reading site for an Obsidian vault, restyled through the tokens in app/globals.css.
colors:
  ground: "oklch(1 0 0)"
  ground-dark: "oklch(0.165 0 0)"
  ink: "oklch(0.2 0 0)"
  ink-dark: "oklch(0.95 0 0)"
  ink-muted: "oklch(0.45 0 0)"
  ink-muted-dark: "oklch(0.75 0 0)"
  signal: "oklch(0.5 0.24 265)"
  signal-dark: "oklch(0.74 0.15 265)"
  rule: "oklch(0.9 0 0)"
  rule-dark: "oklch(1 0 0 / 13%)"
  raised: "oklch(0.97 0 0)"
  raised-dark: "oklch(0.21 0 0)"
  popover-dark: "oklch(0.2 0 0)"
  destructive: "oklch(0.55 0.22 27)"
  destructive-dark: "oklch(0.7 0.19 22)"
  highlight: "oklch(0.93 0.12 95)"
  highlight-dark: "oklch(0.45 0.1 95)"
typography:
  display:
    fontFamily: "Schibsted Grotesk Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2.5rem, 1.83rem + 2.96vw, 4.75rem)"
    fontWeight: 600
    lineHeight: 1.02
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "Schibsted Grotesk Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(1.75rem, 1.52rem + 1.02vw, 2.5rem)"
    fontWeight: 600
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Schibsted Grotesk Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(1.75rem, 1.52rem + 1.02vw, 2.5rem)"
    fontWeight: 600
    letterSpacing: "-0.025em"
  prose-h2:
    fontFamily: "Schibsted Grotesk Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(1.375rem, 1.25rem + 0.56vw, 1.75rem)"
    fontWeight: 650
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  card-title:
    fontFamily: "Schibsted Grotesk Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(1.125rem, 1.05rem + 0.37vw, 1.375rem)"
    fontWeight: 600
    lineHeight: 1.375
    letterSpacing: "-0.025em"
  lede:
    fontFamily: "Schibsted Grotesk Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(1.375rem, 1.25rem + 0.56vw, 1.75rem)"
    fontWeight: 400
  body:
    fontFamily: "Schibsted Grotesk Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(1rem, 0.96rem + 0.19vw, 1.125rem)"
    fontWeight: 400
    lineHeight: 1.7
  label:
    fontFamily: "Schibsted Grotesk Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(0.8125rem, 0.79rem + 0.1vw, 0.875rem)"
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
  4xl: "0.975rem"
  full: "9999px"
spacing:
  gutter: "clamp(1rem, 0.4rem + 2.7vw, 3rem)"
  grid-gap: "clamp(1rem, 0.8rem + 0.9vw, 1.5rem)"
  section: "clamp(3rem, 2rem + 4.4vw, 6rem)"
  header-height: "4rem"
  measure: "62ch"
  page-width: "90rem"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
    rounded: "{rounded.lg}"
    height: "2rem"
    padding: "0 0.625rem"
  button-outline:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    height: "2.25rem"
    padding: "0 0.625rem"
  button-outline-hover:
    backgroundColor: "{colors.raised}"
  badge-tag:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.4xl}"
    height: "1.25rem"
    padding: "0.125rem 0.5rem"
  card-image-well:
    backgroundColor: "{colors.raised}"
    rounded: "{rounded.lg}"
  callout:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "1rem 1.25rem"
  header-bar:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    height: "{spacing.header-height}"
  nav-item:
    textColor: "{colors.ink-muted}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    height: "2.25rem"
    padding: "0 0.75rem"
  nav-item-current:
    textColor: "{colors.ink}"
  theme-toggle-pressed:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    size: "2rem"
---

# Design System: obase CMS starter

## Overview

**Creative North Star: "The Grid Handbook"**

The template is a Swiss grid handbook pared down for reading. One grotesk sets every line of text on a quiet 12-column grid; titles sit flush left at display size and everything else aligns to the same columns. Near-black ink on a white ground (and the reverse in dark), greys between, and one signal blue that marks where the reader is. Hairline rules separate what boxes and shadows would separate elsewhere.

The look is neutral on purpose. A derived site changes the tokens in `app/globals.css` (colours, faces, the type scale, the radius, the grid's widths) and every component follows, because components read token names, never values. This file describes those tokens by role first, then the values this template ships with. It rejects the blog default of a centred title over a cover image inside a card-shaped page.

The quality bar for craft is OpenAI's post and news pages (PRODUCT.md); the structure of the post page and the overview follows them, the look does not.

**Key Characteristics:**

- Every colour is a `light-dark()` pair; the page follows the system scheme, and the theme toggle pins one side with `data-theme` on `<html>`.
- One family for all text, a mono only for code.
- A fluid type scale of seven steps (`--step--1` to `--step-5`) that grows between 360 and 1440 px.
- A 12-column page grid (`page-grid`) inside 90rem with fluid gutters; titles and bodies start at column 3 from `lg` up.
- Hairline rules, small radii, no shadows on the page itself.

## Colors

An achromatic palette with one blue accent; the greys do the structural work, the blue only says "here".

### Primary

- **Signal blue** (`--signal`, light oklch(0.5 0.24 265), dark oklch(0.74 0.15 265)): the current item (nav underline, category tab, contents list, book sidebar, mobile menu), keyboard focus (`--focus`, `--ring`), link and card-title hover (`--link-hover`), the text caret and form accents, footnote references. A 22% mix of it tints `::selection`.

### Neutral

- **Ground** (`--ground`, white / oklch(0.165 0 0)): the page, the header bar, cards.
- **Ink** (`--ink`, oklch(0.2 0 0) / oklch(0.95 0 0)): all body text and headings, links at rest (`--link`), and the fill of primary buttons (`--primary`).
- **Muted ink** (`--ink-muted`, oklch(0.45 0 0) / oklch(0.75 0 0)): ledes, meta lines, labels, nav items at rest, descriptions. Holds 7:1 on the ground.
- **Rule** (`--rule`, oklch(0.9 0 0) / white at 13%): every hairline, border and input outline (`--border`, `--input`).
- **Raised** (`--raised`, oklch(0.97 0 0) / oklch(0.21 0 0)): the one step of raised surface: code, callouts, empty image wells, the pressed theme button, hover fills (`--secondary`, `--muted`, `--accent`).
- **Popover** (`--popover`, white / oklch(0.2 0 0)): menus, sheets and dialogs.

### Supporting

- **Destructive** (`--destructive`, oklch(0.55 0.22 27) / oklch(0.7 0.19 22)): errors in shadcn primitives only.
- **Highlight** (`--highlight`, oklch(0.93 0.12 95) / oklch(0.45 0.1 95)): Obsidian `==highlighted==` text, behind ink.

### Named Rules

**The One Signal Rule.** Signal blue marks the current item, focus and hover, and nothing else. It is never a solid fill behind text; the selection tint is its only tinted surface.

**The Mapped Names Rule.** shadcn's names (`--background`, `--primary`, `--muted`, ...) point at the palette above. Restyle the palette tokens; change a shadcn name only to give it a different role.

## Typography

**Body and display font:** Schibsted Grotesk Variable (self-hosted from `@fontsource-variable/schibsted-grotesk`), falling back to `ui-sans-serif, system-ui, sans-serif`. `--font-display` points at `--font-body`, so a site can give headings their own face by changing one token.

**Code font:** JetBrains Mono Variable (`@fontsource-variable/jetbrains-mono`), for inline code and code blocks only.

Faces are swapped by changing the two imports at the top of `app/globals.css` and the `--font-*` names. `font-size-adjust: from-font` keeps fallbacks close in size.

### Hierarchy

The scale is `--step--1` to `--step-5`, mapped onto Tailwind's `text-sm` to `text-3xl` and `text-display`, so `text-lg` and the rest follow a restyle.

- **Display** (600, `--step-5`, line-height 1.05, -0.035em): home titles only (`PageHeader` at `size="display"`), in a box of two rows of `--step-3`, shrinking to `--step-3` when long.
- **Headline** (600, `--step-3`, line-height 1.15, tight tracking): post, page, book page and overview titles (`FitTitle`, `PageHeader` at `size="page"`), in a box of two rows of `--step-1`, shrinking to `--step-1` when long.
- **Title** (600, `--step-3`, tight tracking): section headings below the body ("Keep reading", "Latest").
- **Prose h2 / h3** (650, `--step-2` / `--step-1`, line-height 1.25 / 1.3): headings inside markdown bodies.
- **Card title** (600, `--step-1`, line-height 1.375, tight tracking): post cards.
- **Lede** (400, `--step-1`, line-height 1.35, muted ink): the description under a title (`FitDescription`), at `--measure`, in a box of three rows of `--step--1`; a long one shrinks to `--step--1`.
- **Body** (400, `--step-0`, line-height 1.6 on the page and 1.7 in `.prose`, at most `--measure` = 62ch).
- **Label** (400 or 500, `--step--1`): meta lines, nav items, tabs, contents lists, footer links.

### Named Rules

**The One Family Rule.** One grotesk carries headings, body and interface; weight and size make the hierarchy. The mono appears only inside code.

**The Measure Rule.** Running text never exceeds `--measure` (62ch); ledes and descriptions use the same cap.

**The Fixed Title Space Rule.** A title and a description each get a box of their own, whatever the text's length and whether it is there at all, so the body starts at the same height on every page of a kind and the overview's tabs stay put between categories. A text starts as one row at full size and shrinks to fill two rows, then three, in the same box (`fit-rows`, estimated from the text's length and its container's width). A title's box holds two rows of its smallest size; a title too long even for that takes more room and is never cut. A description's box holds three rows of label text; past them it is cut with an ellipsis.

## Layout

- **Page grid** (`page-grid` utility): 12 equal columns, `--grid-gap` between them, `--gutter` at the sides, at most `--width-page` (90rem). A child spans all 12 until it sets `col-span-*` / `col-start-*`. `page-width` gives the same width and gutters without the grid.
- **Breakpoints:** Tailwind's defaults (`sm` 40rem, `md` 48rem, `lg` 64rem, `xl` 80rem). The grid placements apply from `lg`; below it everything stacks in one column.
- **Post** (from `lg`): the side column, from the title's row, (columns 1–2) holds the facts (published, reading time, authors, category) and the sticky "On this page" list; the title runs on columns 3–11, the lede and body on 3–9, the lead image on 3–12. Below `lg` the facts follow the lede as a 2- or 4-column definition list, and the contents fold into a disclosure above the body.
- **Book page:** the book's page tree in a sticky sidebar (columns 1–3, 1–2 from `xl`), the article on 4–12 (3–9 from `xl`), "On this page" on 11–12 from `xl`. Below, both fold into disclosures. The breadcrumbs' row is kept on the start page too and sits in the top space, so the title starts at the same height as on other pages.
- **Content column:** from `lg`, every page's title, lede and content start at column 3 (homes and overviews too, so nothing jumps between pages); card grids, tabs and sections below a title run on 3–12 (`ContentColumn`), reading text stops at 9. Columns 1–2 hold only a post's facts, a page's contents and a book's tree.
- **Overview:** title in the content column, category tabs on a hairline, then every post as the same card in a grid of 1, 2 or 3 columns (`sm`, `lg`) with "Show more". A card stays one column wide however few posts there are, so six fill two rows on a 16:9 screen.
- **Footer:** one bar at `page-width`, 1.5rem above and below: the site title, the footer menu inline, and at the end the site's links as icons, the developer aids, the template link and the privacy settings. It wraps on narrow screens.
- **Vertical rhythm:** `--space-section` between major blocks (the footer's margin), hairline plus 2.5–3rem before a section heading; a title block is compact: `--space-title` (1.5rem) above the title, 0.5rem to the description's box, 1rem below it; 3rem between card rows.
- **Header:** sticky, `--header-height` (4rem) tall; `scroll-padding-top` keeps anchors clear of it.

**The Upper Third Rule.** A page's title block stays short, so on a 16:9 screen the side column's "On this page" starts in the upper third to two fifths of the viewport, never mid-screen.

**The Shared Columns Rule.** Titles, ledes, bodies and footers start on the same grid lines; nothing is centred on the page except the "Show more" button.

## Elevation & Depth

The page is flat. Separation comes from hairline rules (`--hairline`, 1px of `--rule`) and the one raised tone. Only layers that float above the page (navigation menu panel, dropdowns, the mobile sheet, dialogs, toasts) cast a shadow.

**Shadow vocabulary:**

- `--shadow-float` (`0 8px 24px -6px oklch(0 0 0 / 18%), 0 2px 6px -2px oklch(0 0 0 / 10%)`): the defined token for floating layers. The shadcn primitives currently use their own Tailwind shadows (`shadow`, `shadow-md`, `shadow-lg`) with a `ring-1 ring-foreground/10` edge instead.

**The Hairline Rule.** Where another site would draw a box or a shadow, this one draws a 1px rule: under the header, above the footer, between tabs and content, around disclosures, above the pager and the author box.

## Shapes

- **Radius** (`--radius`, 0.375rem): one base value; Tailwind's `rounded-sm` to `rounded-4xl` are multiples of it, so a restyle changes every corner at once. Images, covers, code blocks, callouts and buttons use `rounded-lg` (the base). Inline code uses `rounded-sm`.
- **Round:** author pictures (`rounded-full`). Tag badges are pills (`rounded-4xl`).
- **Frames:** card covers keep a 3:2 frame, post lead images 16:9 (2:1 from `lg`); an empty frame stays a raised well so grids line up.
- **Borders:** 1px `--rule`. The only thicker line is the 2px signal underline of the current category tab and nav item.

## Components

### Header bar

Quiet and sticky. The CMS's logo (1.75rem tall, at its own ratio) and the site title (600, `--step-0`) at the start; a wordmark logo stands alone, its alternative text naming the site; the main menu after it, languages and the theme toggle at the end, a hairline below. Below `lg` the bar keeps the title and a menu button that opens a sheet with the same items as a tree. From `lg` up the same button replaces the menu whenever its items do not fit beside the title and the controls (a long CMS menu); the languages and the theme toggle stay in the bar, and the sheet repeats them. The full menu shows until the page's JavaScript has run; without JavaScript it scrolls sideways inside the bar.

- **Nav item:** ReUI's navigation menu (shadcn's trigger style): muted label text, 2.25rem tall, `rounded-lg`, a muted fill and ink on hover. The item of the current section (its page and every page below it, its sub-items' pages included) is ink with a 2px signal underline that lands on the header's hairline (`aria-current` "page" on its own page, "true" below it).
- **Link to another site:** a menu item with a URL (header, mobile menu, footer) ends in Lucide's `arrow-up-right` at 0.9em after a 0.25rem gap, in the label's colour (mirrored in right-to-left languages). It opens in a new tab, and screen readers hear "(another site, opens in a new tab)" after the label.
- **Submenu:** a Base UI navigation menu panel (20rem), fixed under its item while the page scrolls, listing the parent item first, then its children.
- **Theme toggle:** ReUI's theme toggle on next-themes: one 2rem outline icon button whose sun and moon turn into each other; it switches to the other side and is labelled with it. Until the first click the page follows the system.
- **Languages:** plain links; the current language is ink and 500, the others muted.

### Post card

The card is not a box: a cover frame on the raised tone, then a meta line (category or book, date) in muted label text, the title, and up to three lines of description. The title link's `::after` covers the card, so the whole card is clickable and readers hear one link. Hover turns the title signal blue. Every card has the same size.

### Category tabs

Plain links on a hairline, label size, muted; the current tab is ink, 500, with a 2px signal bottom border over the hairline. They scroll sideways on narrow screens and need no JavaScript.

### Contents lists

"On this page" is a list on a start-side hairline; the section in view gets a signal start border and ink text, h3 entries indent further. The book sidebar is a tree with nested hairlines; the current page is signal and semibold.

### Disclosure

A native `<details>` between two hairlines with a chevron that turns when open; used for the folded side column below `lg`.

### Buttons

From shadcn base-nova: `default` is an ink fill with ground text, `outline` a ground fill on a hairline that turns raised on hover ("Show more", at `lg`, 2.25rem). Both `rounded-lg`, 500 weight, label size; `active` nudges down 1px; disabled is 50% opacity.

### Badge (tags)

`secondary` badges: raised fill, ink text, 0.75rem 500, pill-shaped. Tags are not links.

### Callout

An Obsidian callout is a raised box on a hairline with `rounded-lg` and 1rem / 1.25rem padding; its title is 650. Foldable callouts are `<details>`.

### Code block

Shiki output with both themes following the colour scheme, 1rem / 1.25rem padding, `rounded-lg`. A copy button (2rem, ground fill, hairline) appears on hover and on focus.

### Pager and author box

Previous and next sit below a hairline, a muted label with an arrow over the title in 500; the title turns signal on hover. The author box is a hairline, a round picture, a muted "Written by" label, the name in 600 and the description in muted ink.

### Footer

One quiet bar above a hairline: the site title in 600, the footer menu as muted label links that turn ink on hover, then 2rem icon links (a globe, named by host; a GitHub mark for github.com, shown only when the star button is off), the `dev` flag's status icon, and the template's star button (ReUI's star count button: an outline `sm` button with the GitHub mark, "Star" and the count after a hairline).

## Do's and Don'ts

### Do:

- **Do** restyle through the tokens in `app/globals.css` first: palette, `--font-*`, `--step-*`, `--radius`, `--gutter`, `--grid-gap`, `--width-page`, `--measure`.
- **Do** give every new colour a `light-dark()` pair and map shadcn's names onto it instead of writing values in components.
- **Do** mark the current item with signal blue (text, a 2px underline or a 1px start border) and `aria-current`.
- **Do** separate blocks with a 1px `--rule` hairline and `--space-section`.
- **Do** place titles and bodies on the page grid (`page-grid`, columns 3–9 for reading from `lg`) and cap running text at `--measure`.
- **Do** keep transitions to colour, opacity and the disclosure chevron, at `--duration-fast` (120ms); reduced motion turns them off.
- **Do** keep one focus style: a 2px solid `--focus` outline with a 2px offset. It is one unlayered rule in `app/globals.css` that also replaces the rings of `components/ui`; elements focused only by script (`tabindex="-1"`) get none.

### Don't:

- **Don't** use signal blue as a fill behind text, as a background for buttons or badges, or for decoration.
- **Don't** centre titles or put a title over a cover image.
- **Don't** wrap cards or sections in bordered boxes or give them shadows; only floating layers cast a shadow.
- **Don't** add a label or kicker above a post title; the post's facts belong in the side column, and a card's meta line carries only real data (category or book, date).
- **Don't** add a second sans or a display face beside the grotesk without changing `--font-display` for all headings.
- **Don't** give callouts a coloured side bar; a callout is a raised box on a hairline. (Blockquotes keep the typography plugin's start border in `--rule`.)
