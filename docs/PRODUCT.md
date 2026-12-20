# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary: Obsidian writers deciding on osBase CMS.** People who write in Obsidian and want their notes on a website. They arrive from the plugin directory, GitHub or a link, and want to know in seconds what the plugin does and whether it fits their setup (Obsidian, SupaBase Jump, their own Supabase).
- **Then: users learning it.** The same people after installing: they follow the Start lessons in order, then come back for one task (How-to), an exact name or value (Reference), or the why (Explanation).
- **Also: developers.** People who connect a website to the CMS or change the plugin; they read the Architecture section and the database reference.

## Product Purpose

The website of osBase CMS, the Obsidian plugin that turns a vault synced by SupaBase Jump into a CMS. It is the plugin's documentation and its news (Updates), written in Obsidian with the plugin itself and published from Supabase: the site is its own demonstration.

Success: a writer understands the promise ("Write in Obsidian. Publish on your site.") from the first screen, starts the lessons in one click, and finds any task, setting or concept within a few seconds later on.

## Positioning

An independent community plugin, not a hosted service: the writer's own Supabase holds the content, and any website can read it. The site shows that by being such a website.

## Operating Context

- The content lives in the vault `vault/` of osbase-cms and in its development Supabase; this site renders it. Text changes happen in the vault, never in this code.
- `docs/` is a copy of the obase-cms-starter template, kept as a git subtree: this site changes it freely and pulls template updates with `git subtree pull`.
- GitHub Actions builds the static site from Supabase and publishes it on GitHub Pages.

## Capabilities and Constraints

- Everything the template offers: pages, the docs as a multipage book with a sidebar, Updates as posts, menus and languages from the CMS, static export and server mode, privacy by default (no cookies, no third-party requests; fonts are self-hosted).
- **Component library: shadcn/ui** on Base UI with lucide icons and Tailwind CSS 4; the tokens in `app/globals.css` carry the brand.

## Brand Commitments

The osBase CMS brand kit (the vault's post "The osBase CMS brand kit", its `brand.css` and the home sketch `concept.png`) is binding:

- **Name:** osBase CMS (lowercase "os", capital "B", a space before "CMS"). Tagline: "Write in Obsidian. Publish on your site."
- **Mark:** a lowercase "o" in orange #FA7416, shown on an ink background in icons. In the wordmark only the "o" is orange; the "s" has the colour of "Base". The wordmark (`wordmark.svg`, dark: `wordmark-dark.svg`) at 198 × 39 px with 12 px free space; its link is named "osBase CMS".
- **Colours:** ink #202938 (text, dark backgrounds), paper #FAF9F5 (light backgrounds), oat #E7DECE (lines), orange #FA7416 (the mark and artwork only), rust #A63D12 (links). Dark theme: ink ground, paper text, light-orange #FFAA71 links.
- **Type:** titles in Lora 700; text and navigation in DM Sans 400 and 700. Body 17 px, line height 1.6, at most 68 characters a line.
- **Home:** the sketch's composition: the tagline as a large Lora heading, a one-line lede, the first steps as rust arrow links, and the orange "o" on a tilted ink card over an oat card. No label above the heading.
- **Footer:** "Independent community plugin" and the plugin's version.

## Evidence on Hand

- The docs themselves (Start, How-to, Reference, Explanation, Architecture) and the Updates posts in the vault.
- The example site Crumb & Co (the `mockups` vault), which every docs screenshot shows.
- No testimonials, usage numbers or press exist; do not invent any.

## Product Principles

1. **The promise first.** The first screen says what osBase CMS does and where to start; nothing competes with it.
2. **Reading is the job.** Docs pages are calm, legible and easy to scan: structure and wayfinding before decoration.
3. **The brand is the kit.** Use its colours, fonts and mark as given; orange is never text or a button.
4. **The vault decides.** Words, menus and structure come from the vault; the code only lays them out.
5. **Accessible by default**, in both themes.

## Accessibility & Inclusion

WCAG 2.2 AA is the floor; meet AAA where feasible (text contrast, reading comfort, focus visibility). Links in rust (6.0:1 on paper) and light orange (7.8:1 on ink) pass AA as text; orange, at 2.6:1 on paper, never carries text.
