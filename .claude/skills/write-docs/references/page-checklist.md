# Page checklist

Writers run it before handing a page back; reviewers check against it. A page passes when every line
holds. The storage rules (frontmatter, folder, images) are defined in `obase-cms` →
`references/user-guide.md`; this list only makes sure they were applied.

## The page as a CMS note

- [ ] Saved where `obase-cms` → `references/user-guide.md` says (the book folder in the vault, never
      `docs/user-guide`), under a unique, specific note name.
- [ ] Frontmatter complete as that reference lists it: `title` (at most 60 characters), `description`
      (50–160 characters, counted), `date`, `draft: false`, `audience` as a link to an audience entry,
      `order`, `prev`/`next` agreeing with the neighbours. No `up` (the section folder nests the page).
      Flat values, quoted wikilinks, no `type`.
- [ ] Images are in the book's images folder and every embed has alt text; needed screenshots are
      listed for the orchestrator, not invented.
- [ ] Every wikilink points at an existing note; external links go to real URLs, never the repo's
      developer docs.

## Body

- [ ] No H1, no repeated title. Opens with one or two sentences saying what the reader gets.
- [ ] One Diátaxis type, the one in the outline; other material is moved out and linked.
- [ ] Fits its `audience` level (see `audience-ladder.md`); beginner pages: one goal, about five steps at
      most, no code to understand, screenshots where clicks are meant, new terms explained in plain words.
- [ ] Uses only features from its rung of the ladder and below; links back instead of repeating.
- [ ] Code blocks have a language; example notes in ```` ```markdown ```` blocks name their folder and
      are valid CMS notes for it (per `obase-cms` → `references/cms-syntax.md`).
- [ ] No HTML, callouts, Dataview, note embeds or other plugin syntax.

## Facts

- [ ] Every command name, setting, folder, property, view and column name and issue code matches
      `obase-cms` (and through it the code). Nothing from older models: no `type` property, no site
      note, no menu notes.
- [ ] Nothing tells the reader they need the book's folder or the dev vault's own settings; they are our
      example content.

## Language

- [ ] Passed the humanizer skill: no staged contrasts, one-line closers, forced triads, inflated or
      salesy words, stock AI vocabulary, bold labels, filler.
- [ ] Second person, short sentences, international English, the same terms as the rest of the book.
