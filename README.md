# <div align="center">osBase CMS</div>

osBase CMS is a realtime website editor, right in your Obsidian vault. Write your pages, blog posts, menus and authors as notes, and mark each one as Draft, Scheduled or Published. SupaBase Jump copies them to your own Supabase project, and the plugin keeps them in order there.

With most tools that publish from Obsidian, editing a note doesn't change your website yet. Someone first has to publish the whole site again, often in steps made for developers, and until then visitors see the old version. osBase CMS doesn't need that step. Your notes wait in a database, and your website reads them the moment a visitor opens a page. Fix a typo or schedule a post, and the site shows it as soon as Obsidian has synced.

You still need a website on top, built once. That part is simple, because osBase CMS already delivers everything it shows: texts, images, menus and languages. I'm working on a ready-made website template that will make starting even easier.

<br />

<div align="center">

**Note:** this is an unofficial plugin. It is not made by or affiliated with Supabase or Obsidian.

</div>

<div align="center">
  <a href="https://github.com/knifflig/osbase-cms/releases">
    <img src="https://img.shields.io/github/v/release/knifflig/osbase-cms?style=for-the-badge&sort=semver&include_prereleases&label=LATEST&color=FA7416" alt="Latest release" />
  </a>
</div>

<br />

![The journal of the example bakery Crumb & Co as cards in the osBase CMS dashboard in Obsidian: six posts, each with a cover photo, title, date, description, tags, status (Scheduled, Draft or Published), authors and category](assets/dashboard-cards.png)

## Demo

**Your content at a glance.** The dashboard `CMS.base` shows every post, recipe, page and author as a card with its cover photo and status: Published, Draft, Scheduled or Expired.

**A real site to explore.** The branch [`mockups`](https://github.com/knifflig/osbase-cms/tree/mockups) holds a complete example vault: Crumb & Co, a small bakery with a journal, recipes, a baking course in several chapters, authors, categories, a German version and a members-only post. Check it out into an empty folder and open it in Obsidian to take the tour.

## What it does

- **Pages, posts and menus.** Notes in `pages` become your site's pages. Notes in a content folder, such as `content/posts`, become posts. You set up the header and footer menus in the plugin's settings.
- **Drafts and schedules.** A note stays private while it is a draft. Give it a date in the future and it goes online then; give it an end date and it goes offline again.
- **Authors, categories and your own groups.** Link posts to collections such as authors, categories or "beginner" and "expert", and your website can list and filter by them.
- **Images done right.** Covers, alternative text, captions and credits, with image sizes filled in for you.
- **More than one language.** Translate a page or post and link the versions; each language gets its own addresses and home page.
- **Links that don't break.** Rename or move a note and its old address leads to the new one.
- **Books, courses and series.** Write one post with several chapters, each on its own page.
- **Members only.** Mark a note for signed-in readers and it stays hidden from everyone else.
- **One-click checks.** **Check all content** tells you what keeps a note from going online and how to fix it.
- **Your data, your project.** Everything lives in your own Supabase project. Your website reads only what you published.

## Getting started

### 1. Set up SupaBase Jump

osBase CMS publishes what [SupaBase Jump](https://github.com/brianstm/obsidian-supabase-jump) syncs. Install it, run its database setup, connect your vault and turn on **Sync settings, themes and plugins**. osBase CMS keeps its settings in your vault, and your database reads them from the synced copy.

You need a Supabase project (the free plan is enough to start) and Obsidian 1.13.2 or newer, on desktop or mobile.

### 2. Install the plugin

Open **Settings → Community plugins → Browse**, search for `osBase CMS`, then install and enable it.

If it isn't listed yet, install it with BRAT, a plugin that installs other plugins from GitHub:

1. In Obsidian, open **Settings → Community plugins → Browse**, then install and enable BRAT.
2. In BRAT's settings, click **Add beta plugin**, paste `https://github.com/knifflig/osbase-cms` and confirm.
3. Turn on osBase CMS under **Community plugins**.

You can also install it by hand: download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/knifflig/osbase-cms/releases), put them in `<your vault>/.obsidian/plugins/osbase-cms/`, then restart Obsidian.

### 3. Set up your database

1. Open **Settings → osBase CMS → Sync plugin**. Under **Database**, click **Show setup SQL**. Select all and copy it (Cmd+C on a Mac, Ctrl+C elsewhere).
2. In your Supabase project, open the **SQL Editor**, paste and click **Run**.
3. Run **SupaBase Jump: Sync now** from the command palette. Then click **Show registration SQL**, copy it and run it in the SQL Editor too.

The setup is safe to run again after an update.

### 4. Write

Under **Website**, give your site a title and sync again. It worked when **Sync plugin** shows a badge with a check mark and the registration SQL returns a number. Next, follow the tutorial [Publish your first post](https://knifflig.github.io/osbase-cms/en/start/publish-your-first-post).

## Using it

### The dashboard

**Create dashboard** makes `CMS.base`, a base with a view for each content folder and a **status** column. With [Bases CMS](https://github.com/davidvkimball/obsidian-bases-cms) installed, the views show cards with cover photos, and you can publish many notes at once.

### Commands

- **New note in…** creates a page, post or collection entry with the right properties
- **New multipage post** and **New next chapter** start and continue a course or series
- **New media note** adds alternative text, caption and credit to an image
- **Check this note** and **Check all content** list problems and how to fix them
- **Create dashboard** and **Repair dashboard**
- **Autosetup** creates the folders, home page and footer pages you are missing
- **Show setup SQL**, **Show removal SQL** and **Show debug report**, each in a box to copy from
- **Open log**

### Works well with

These plugins are optional. **Settings → osBase CMS → Features** shows which ones you have.

- [Pretty Properties](https://github.com/anareaty/pretty-properties) shows a note's cover, banner and icon at the top of the note.
- [Front Matter Title](https://github.com/snezhig/obsidian-front-matter-title) shows each note's title instead of its file name.
- [Bases CMS](https://github.com/davidvkimball/obsidian-bases-cms) shows the dashboard as cards.
- [Folder notes](https://github.com/LostPaul/obsidian-folder-notes) is needed for Multipage content.

## How it works

You write in Obsidian. SupaBase Jump copies your vault to your Supabase project. The setup SQL of osBase CMS reads the synced notes and settings and keeps a set of views up to date: `cms_entries`, `cms_menus`, `cms_site` and the others. Your website reads the published content from those views with your project's public key.

osBase CMS doesn't build or host a website for you. You bring one, or build one, that reads the views. [Read your content from a website](https://knifflig.github.io/osbase-cms/en/docs/how-to/read-your-content-from-a-website) shows the queries, with typed results in [supabase/types.ts](supabase/types.ts).

## Documentation

The documentation is the website of this project, written with osBase CMS itself in the vault [`vault`](vault).

- [Start](https://knifflig.github.io/osbase-cms/en/start): three short lessons that set everything up.
- [How-to](https://knifflig.github.io/osbase-cms/en/docs/how-to): one task each, such as scheduling a post or translating your site.
- [Reference](https://knifflig.github.io/osbase-cms/en/docs/reference): every command, setting, property and problem message.
- [Explanation](https://knifflig.github.io/osbase-cms/en/docs/explanation): how your notes become a website, and what is public when.
- [Architecture](https://knifflig.github.io/osbase-cms/en/docs/architecture): how osBase CMS is built, for developers.

## Troubleshooting

**A note doesn't show up on the website.** Run **Check this note**. It says whether the note is a draft, scheduled, in a folder the plugin doesn't know, or missing a property, and how to fix it.

**The Sync plugin badge has no check mark.** **Status** on the **Sync plugin** page says what is missing: SupaBase Jump not installed, not connected, or **Sync settings, themes and plugins** turned off.

**Something else is wrong.** Run **Show debug report**, copy it and paste the result into an [issue](https://github.com/knifflig/osbase-cms/issues). It contains no secrets.

## Privacy and security

- Your whole vault is copied to your own Supabase project, but your website can only read published notes and the images they use. Drafts, scheduled and expired notes, and folders and properties you haven't set up, stay private. Notes for members stay hidden from readers who aren't signed in.
- osBase CMS itself makes no network requests. SupaBase Jump does the uploading.
- The plugin reads only the notes in its own folders (pages, content and collections), never the rest of your vault.
- It never touches your clipboard. SQL, the debug report and log records open in a box where you select and copy them yourself.
- There is no telemetry. Logs stay in your vault and your own Supabase project.
- On first start the plugin creates starter folders, a home page and three draft pages for the footer. Otherwise it only creates the notes you ask for.

## Removing it

Click **Show removal SQL** in the plugin's settings, copy it and run it in the SQL Editor. It removes the CMS from your database and leaves your notes and attachments alone. Then uninstall the plugin in Obsidian as usual. [Update or remove the database setup](https://knifflig.github.io/osbase-cms/en/docs/how-to/update-or-remove-the-database-setup) has the details.

## Development

osBase CMS is at version 1.0 and follows semantic versioning: a breaking change to the settings, the properties or the public `cms_*` views gets a new major version. The database setup carries its own schema version in `supabase/cms.sql`, and **Copy setup SQL** always gives you the one that matches the plugin.

```bash
npm install
npm run lint && npm run build && npm test
```

`scripts/setup.sh` starts a real Obsidian with SupaBase Jump and this plugin on a local vault `vault`, filled and synced from a development Supabase; with `DEV_VAULT=mockups` it does the same for the example `mockups`. Neither vault is in git: the docs live in the development Supabase and will be published on the [project website](https://knifflig.github.io/osbase-cms/), and the example is seeded once from the `mockups` branch. The [Deployment view](https://knifflig.github.io/osbase-cms/en/docs/architecture/deployment-view) and [Quality requirements](https://knifflig.github.io/osbase-cms/en/docs/architecture/quality-requirements) describe the environment and the tests.

### The project website

[`docs/`](docs) is the project website: a copy of the [obase-cms-starter](https://github.com/knifflig/obase-cms-starter) template, kept as a git subtree. It is built from the published content in Supabase, not from files in this repository. The workflow [Website](.github/workflows/docs.yml) builds it and publishes it on GitHub Pages. It runs on pushes to `main` that change `docs/`, and by hand (**Actions → Website → Run workflow**) after the content changes.

It needs, once:

- **Settings → Pages → Source: GitHub Actions.**
- Three repository variables (**Settings → Secrets and variables → Actions → Variables**): `DOCS_SUPABASE_URL`, `DOCS_SUPABASE_PUBLISHABLE_KEY` (the public key) and `DOCS_CMS_SITE` (the site's name in the CMS). Until all three are set, the workflow only prints a notice.
- A Supabase that GitHub's runners and visitors can reach, with the template's `cms-media` edge function for images ([its deploy guide](docs/docs/deploy.md)).
- The site's address in the CMS settings: `https://knifflig.github.io/osbase-cms` while the site is on GitHub Pages.

`docs/` is this site's own copy: change it here (its design follows the osBase CMS brand kit). Template updates merge in with:

```bash
git subtree pull --prefix=docs https://github.com/knifflig/obase-cms-starter.git main --squash
```

## License

MIT. See [LICENSE](LICENSE).

## Support

Found a bug or have an idea? [Open an issue](https://github.com/knifflig/osbase-cms/issues).

## Thanks

osBase CMS builds on [SupaBase Jump](https://github.com/brianstm/obsidian-supabase-jump) by Brians Tjipto (MIT), whose setup SQL is included as a test fixture in `supabase/fixtures/jump-setup.sql`. The photos in the example vault come from free photo libraries; each one's photographer and licence are in its media note.
