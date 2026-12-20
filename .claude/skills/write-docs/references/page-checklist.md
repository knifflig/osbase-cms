# Page checklist

Writers run it before handing a page back; reviewers check against it. A page passes when every line
holds. The storage rules (frontmatter, folder, images) are defined in `osbase-cms` →
`references/user-guide.md`; this list only makes sure they were applied.

## The page as a CMS note

- [ ] Saved where `osbase-cms` → `references/user-guide.md` says (`vault/pages/home.md`,
      `vault/pages/Start/` for a tutorial, or its part's folder `vault/pages/Docs/<Part>/`), under
      a unique, specific note name.
- [ ] Frontmatter is `title` (at most 60 characters), `description` (50–160 characters, counted),
      `draft: false`, and `order` on a section note (`Start` 1, `Docs` 2), a part note under Docs
      (1–4) or a page (its place in its section or part; the landing page has none). No `date`, `audience`, `prev`, `next`,
      `same`, `up` or `type`; `slug` only if the file name gives a bad address. Flat values.
- [ ] Images are in `vault/pages/_attachments/` and every embed has alt text; needed screenshots are
      listed for the orchestrator, not invented.
- [ ] Every wikilink points at an existing note; external links go to real URLs. A user page that
      needs the developer's view links the Architecture page by wikilink.

## Body

- [ ] No H1, no repeated title. Opens with one or two sentences saying what the reader gets.
- [ ] User pages: one Diátaxis type, the one in the outline; other material is moved out and linked.
- [ ] Architecture pages: one arc42 chapter, the one in the outline, doing that chapter's job (goals,
      constraints, context, strategy, building blocks, runtime, deployment, concepts, decisions,
      quality, risks, glossary); detail of another chapter is linked, not repeated.
- [ ] Fits its intended reader from the outline (see `audience-ladder.md`); beginner pages: one goal,
      about five steps at most, no code to understand, screenshots where clicks are meant, new terms
      explained in plain words.
- [ ] Uses only features from its rung of the ladder and below; links back instead of repeating.
- [ ] Code blocks have a language; example notes in ```` ```markdown ```` blocks name their folder and
      are valid CMS notes for it (per `osbase-cms` → `references/cms-syntax.md`). Examples live only in
      code blocks and screenshots, never as notes in the vault.
- [ ] No HTML, callouts, Dataview, note embeds or other plugin syntax.

## Facts

- [ ] Every command name, setting, folder, property, view and column name and issue code matches
      `osbase-cms` (and through it the code). Nothing from older models: no `type` property, no site
      note, no menu notes.
- [ ] Architecture pages match the code as it is: paths, modules, tables, functions, tests, scripts and
      rules exist under the names given.
- [ ] Nothing tells the reader they need this vault's own notes or settings; they are the docs' site,
      not part of the plugin.

## Language

- [ ] Passed the humanizer skill: no staged contrasts, one-line closers, forced triads, inflated or
      salesy words, stock AI vocabulary, bold labels, filler.
- [ ] Short sentences, international English, the same terms as the rest of the docs; user pages in
      the second person.
