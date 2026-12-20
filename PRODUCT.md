# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary: writers.** People who write in Obsidian and want their vault published as a website with little setup. They start a site from this template (themselves or with a developer) and then mostly write; the site follows their notes.
- **Then: readers.** The visitors of those sites, who read what the writer publishes: posts, pages, multipage books and docs, author and category pages.
- Sites built from the template live in their own repositories and bring their own brand. The first one is the owner's personal blog, a separate repository whose content includes the documentation of obsidian-supabase-cms and of this template.

## Product Purpose

obase-cms-starter is the website half of an Obsidian-based CMS: SupaBase Jump syncs the vault to Supabase, obsidian-supabase-cms turns it into a content model, and this template reads that model with the publishable key and renders the site.

Success: a writer gets a complete, accessible, multilingual-ready reading site from their vault without designing or building the foundation, and a derived site can take on its own identity mostly by changing global styles.

## Positioning

The only website starter made for the obsidian-supabase-cms content model: pages, content bases (posts, books, series), collections (authors, categories, media), menus, translations and redirects come from the writer's notes and plugin settings, so the site's structure is whatever the vault says it is.

## Operating Context

- Writers work in Obsidian; publishing is syncing the vault. They do not edit the site's code to publish.
- The site is built from Supabase content either as a static export (default, any static host) or as a Node.js server (`next start`), from one code base.
- Developers (and coding agents) start a new site by creating a repository from this template, then restyle and extend it.

## Capabilities and Constraints

- **Complete but neutral.** The template is a finished, state-of-the-art reading site out of the box, not a skeleton: every content type is styled, and the page foundation is complete (responsive behaviour across display sizes, CSS and Tailwind configuration, a well-built header, main body and footer following established layout practice). Its look is deliberately neutral, so a derived site can take it in very different directions.
- **Restyle through global configuration first.** Design tokens and global CSS carry the look; a derived site should get far by changing them before it alters or replaces any component.
- **Reusable components ship with it**: a good set of preloaded, integrated components that pages and derived sites build on.
- **Component library: shadcn/ui** on Base UI (style base-nova), with lucide icons and Tailwind CSS 4. Components consume the design tokens in `app/globals.css`.
- **Languages.** Multi-language through next-intl: the languages, the default one and each language's home come from the CMS. UI strings live in `messages/`; English is the fallback. Right-to-left languages are supported.
- **Content model: CMS read API 1.0.** The template reads only the public read API of obsidian-supabase-cms (`cms_*` views, `cms_resolve`) and checks its major version at build. It never writes to Supabase. Images come through the template's `cms-media` edge function.
- **Both site modes must keep working**: static export and server.

## Brand Commitments

- **Quality bar** (the craft level, not the look): OpenAI's post pages (for example openai.com/index/human-oversight-of-ai-research/) and news overviews (openai.com/news/safety-alignment/), Stripe and Linear; for the overview's structure also next-blog-starter.vercel.app.

The template carries no brand of its own beyond its name, obase CMS starter. Name, logo, voice and visual identity belong to each derived site; the owner's personal blog has its own, kept in its repository.

## Evidence on Hand

- The example vault in obsidian-supabase-cms: an example site with posts, pages, authors, categories, menus and the CMS's user documentation as a multipage book. It is the test content.
- The documentation of obsidian-supabase-cms and of this template, which the owner's blog will publish.
- No testimonials, usage numbers, case studies or press exist; do not invent any.

## Product Principles

1. **Reading is the job.** Every content type the CMS can publish renders completely and comfortably; structure and legibility come before decoration.
2. **Complete, then neutral.** Ship a finished foundation and component set with a restrained look, so derived sites start from quality instead of from scratch.
3. **Global first.** Prefer tokens and global styles over component edits; keep components consuming the shared configuration so a restyle propagates.
4. **Accessible by default.** Accessibility is part of "complete", in every component and every language.
5. **The vault decides.** Navigation, structure and languages follow the writer's notes and settings, never hard-coded assumptions.

## Accessibility & Inclusion

WCAG 2.2 AA is the floor; meet AAA where feasible (for example text contrast, reading comfort, focus visibility) without giving up function. Multilingual sites need correct `lang` attributes and must hold up with longer translations.
