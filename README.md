# <div align="center">osBase CMS</div>

<div align="center">

**Realtime website editor, right in your Obsidian vault.**

<a href="https://github.com/knifflig/osbase-cms/releases">
  <img src="https://img.shields.io/github/v/release/knifflig/osbase-cms?style=for-the-badge&label=LATEST&color=FA7416" alt="Latest release" />
</a>

</div>

<br />

![On the left, the recipes of the example bakery Crumb & Co as cards in the osBase CMS dashboard in Obsidian, with photo, date, description, tags, status and author. On the right, the same recipes on the bakery's website in the preview beside it.](assets/vault-and-website.png)

osBase CMS turns your Obsidian vault into the editor of your website. Your pages, blog posts, authors and images are notes, and your menus are a few settings. The [SupaBase Jump](https://community.obsidian.md/plugins/supabase-jump) plugin syncs them to your own Supabase project, an online database with a free plan. The website that comes with osBase CMS shows them from there.

Your website reads each page from your database when a reader opens it, so there is no publish step and nothing to rebuild. Fix a typo, finish a draft or schedule a post, and readers get the new version. A page that is already open changes by itself. While you write, click the globe in the note's header to open its page beside the note and see what your readers will see.

You need Obsidian 1.13.2 or newer on a computer, phone or tablet, the SupaBase Jump plugin and a Supabase project. The free plan is enough to start.

osBase CMS is an unofficial plugin. Obsidian and Supabase don't make it and aren't affiliated with it.

## Try the example

Crumb & Co is a small bakery with a journal, recipes, a baking course in three chapters, two authors, a German version and a post for members only. Download [the example vault](https://github.com/knifflig/osbase-cms/archive/refs/heads/mockups.zip), unpack it and open the folder as a vault in Obsidian. You can browse the notes and the dashboard right away. To see the website, follow [Get started](#get-started) first.

![The journal of Crumb & Co as cards in the osBase CMS dashboard in Obsidian: six posts, each with a cover photo, title, date, description, tags, status (Scheduled, Draft or Published), authors and category](assets/dashboard-cards.png)

## What you can do

- **Write pages and posts.** Notes in the `pages` folder become pages. Notes in `content/posts` become posts. You set the header and footer menus in the plugin's settings.
- **Decide what is public, and when.** A draft stays private. A post with a date in the future goes online on that date, and one with an end date goes offline again. A post can also be for signed-in members only.
- **See your website while you write.** The globe in the header of a note shows its page beside the note on a computer, or in the note's tab on a phone or tablet. You see your drafts there too.
- **Give your website its look.** Pick a theme preset, colours and fonts, or take them from your Obsidian theme. Add your own fonts and CSS if you want more.
- **Organise your content.** Link posts to authors, categories and lists of your own, such as courses or audiences. Write a course or a book as one post with several pages. Translate pages and posts into other languages.
- **Keep links working.** Rename or move a note, and its old address leads to the new one.
- **Check your content.** The command **Check all content** lists what keeps each note from going online and how to fix it.
- **Keep your data.** Everything stays in your vault and your own Supabase project. osBase CMS needs no account and runs no server of its own.

## Get started

These steps take about 15 minutes. The tutorial [Set up osBase CMS](https://knifflig.github.io/osbase-cms/en/start/set-up-osbase-cms/) walks you through them with screenshots.

1. **Set up SupaBase Jump.** Install [SupaBase Jump](https://community.obsidian.md/plugins/supabase-jump), connect it to your Supabase project as its instructions say, and turn on **Sync settings, themes and plugins**. osBase CMS keeps its settings in your vault, and your database reads them from the synced copy.
2. **Install osBase CMS.** In Obsidian, open **Settings → Community plugins → Browse**, search for **osBase CMS**, then install and enable it. If it isn't listed yet, install it with [BRAT](https://github.com/TfTHacker/obsidian42-brat): in BRAT's settings, click **Add beta plugin** and enter `https://github.com/knifflig/osbase-cms`. The first time osBase CMS starts, it creates its folders and a few draft pages to start from: a home page, About us, and Contact, Imprint and Privacy policy for the footer.
3. **Set up your database.** Open **Settings → osBase CMS → Sync plugin** and click **Show setup SQL**. Copy all of it, paste it into the **SQL Editor** of your Supabase project and click **Run**. Run **SupaBase Jump: Sync now** from the command palette. Then click **Show registration SQL** and run it the same way. It adds your vault's website to the database.
4. **Open your website.** Open `pages/home.md` and click the globe in the note's header. If something is still missing, the preview shows **Set up your website**: a checklist with a button for each step that is left. Your home page starts as a draft, so the last step is **Publish home page**. When every step is done, your website appears.

The other starter pages are drafts: only you see them until you publish them. Write your first post with the tutorial [Publish your first post](https://knifflig.github.io/osbase-cms/en/start/publish-your-first-post/).

After you update the plugin, run **Show setup SQL** again. It updates your database in place and keeps your content.

## Put your website online

The website is a set of static files with no content of their own. Any static host can serve it, such as Cloudflare Pages or Netlify. You upload it again only when you update to a new version, never when your content changes.

1. Download `website-<v>.zip` from the latest web app release **webapp-<v>** on the [releases page](https://github.com/knifflig/osbase-cms/releases) and unpack it. The web app has its own version numbers; the one your plugin version uses is in [`pkg/webapp/webapp.json`](pkg/webapp/webapp.json) of that version.
2. Next to `index.html`, add a file `config.json`:

   ```json
   { "supabaseUrl": "https://your-project.supabase.co", "key": "sb_publishable_…", "vaultId": "your-vault-id" }
   ```

   All three values are in SupaBase Jump's settings. `supabaseUrl` and `key` are your Supabase project's URL and publishable key (Jump calls the key **Anon key**). `vaultId` is your vault's **Vault ID** there: it names your site.
3. Upload the folder to your host.

Pages are drawn in the browser, so search engines index them later than plain HTML pages, and link previews in chat apps show a general preview instead of the page's own title and picture. [The web app's README](https://github.com/knifflig/osbase-cms/blob/webapp/README.md#deploy) covers hosts that need extra settings, sites under a sub-path, and sign-in.

You can also build a website of your own on the same data. [Read your content from a website](https://knifflig.github.io/osbase-cms/en/docs/how-to/read-your-content-from-a-website/) shows the queries.

## How it works

SupaBase Jump copies your vault to your Supabase project. The setup SQL of osBase CMS reads the synced notes and settings and keeps a set of views up to date, such as `cms_entries`, `cms_menus` and `cms_site`. The website asks your database, through these views and functions such as `cms_resolve`, for the page a reader opens. It also listens for changes, so an open page updates itself when a note changes.

Each reader gets only what they may see. Visitors see published notes. Signed-in members also see notes for members. You see everything, drafts included.

## Documentation

The documentation is the project's own website, written with osBase CMS.

- [Start](https://knifflig.github.io/osbase-cms/en/start/): three lessons from an empty vault to a website with pages, posts and a menu.
- [How-to](https://knifflig.github.io/osbase-cms/en/docs/how-to/): one task each, such as scheduling a post or translating your site.
- [Reference](https://knifflig.github.io/osbase-cms/en/docs/reference/): every setting, property, command, database view and problem message.
- [Explanation](https://knifflig.github.io/osbase-cms/en/docs/explanation/): how your notes become a website, and what is public when.
- [Architecture](https://knifflig.github.io/osbase-cms/en/docs/architecture/): how osBase CMS is built, for developers.

## Works well with

These plugins are optional. **Settings → osBase CMS → Other features** shows which ones you have.

- [Pretty Properties](https://github.com/anareaty/pretty-properties) shows a note's cover, banner and icon at the top of the note.
- [Front Matter Title](https://github.com/snezhig/obsidian-front-matter-title) shows each note's title instead of its file name.
- [Bases CMS](https://github.com/davidvkimball/obsidian-bases-cms) shows the dashboard as cards and lets you publish many notes at once.
- You need [Folder notes](https://github.com/LostPaul/obsidian-folder-notes) for posts with several pages.

## Troubleshooting

- **A note doesn't show up on your website.** Run **Check this note** from the command palette. It says whether the note is a draft, scheduled, in a folder the plugin doesn't know or missing something, and how to fix it.
- **The preview shows Set up your website.** Follow the step it shows. Each step has a button that does the step or opens the place where you do it.
- **Something else is wrong.** Run **Show debug report**, copy it and paste it into an [issue](https://github.com/knifflig/osbase-cms/issues). It contains no secrets.

## Privacy and network use

- SupaBase Jump copies your whole vault to your Supabase project. Only published notes in the CMS folders and the images they use reach your website. Drafts, scheduled and expired notes stay private, and notes for members stay hidden from readers who aren't signed in.
- **Accounts:** you need a Supabase account and project (the free plan is enough) for SupaBase Jump and your website. osBase CMS has no account, payment or server of its own.
- The plugin reads only the notes in its own folders, never the rest of your vault. It has no telemetry. It never reads your clipboard and writes to it only when you click a copy button. Its logs stay in your vault and your Supabase project.
- **Files outside your vault:** on a computer, the plugin keeps the downloaded website in your computer's cache folder (`osbase-cms/website` in `%LOCALAPPDATA%` on Windows, `~/Library/Caches` on macOS, `$XDG_CACHE_HOME` or `~/.cache` on Linux), and on a phone or tablet in the Obsidian app's own cache folder, so SupaBase Jump doesn't sync it to every device. To find that folder it reads the path of your home folder and those environment variables, nothing else. It removes older versions there, and you can delete the folder at any time: the next preview downloads the website again.
- SupaBase Jump does all the syncing. osBase CMS uses the network only for the website preview:
  - **It downloads the website** from this repository's GitHub releases: `website-<v>.zip` of the web app release `webapp-<v>` that the plugin version was built with, once per web app version, checked against a SHA-256 checksum built into the plugin. A released plugin downloads only from a web app release; a prerelease (through BRAT) downloads the pinned build from its own release, which may be a web app prerelease `webapp-<v>-pre.<n>`. Both get the same file, checked against the same checksum. With **Publishing → Use custom app**, it downloads `website-<version>.zip` of the release `<version>` (your plugin version) of the repository you name instead, checks it against that release's `.sha256` file, and checks that release again each time you open or change the settings. A custom app runs as it is: use one only if you trust it.
  - **It runs a local web server** on a computer while the preview is on: on `127.0.0.1` only, on a port between 47000 and 47999. Nothing outside your computer can reach it, and it stops when you turn **Previews** off. On a phone or tablet there is no server.
  - **It borrows SupaBase Jump's connection**: its Supabase address, publishable key and short-lived access token, kept in memory only. It never reads Jump's refresh token or password, and it stores and logs none of these.
  - **It asks your Supabase project** for its API version and your notes' addresses, so the preview opens the right page. The website in the preview reads your pages and live updates from your project like any visitor.
  - **It loads a custom font from a web address** you enter under **Publishing → Theme → Fonts**, to show it in the font list. Your website's visitors then load that font from there too.
  - It contacts no other host. The website sets no cookies for visitors who aren't signed in.

To stop the preview, turn off **Settings → osBase CMS → Publishing → Previews**. [What is public and when](https://knifflig.github.io/osbase-cms/en/docs/explanation/what-is-public-and-when/) explains who sees what.

## Remove osBase CMS

Open **Settings → osBase CMS → Sync plugin**, click **Show removal SQL**, copy it and run it in the **SQL Editor** of your Supabase project. It removes the CMS from your database. Your notes and attachments stay as they are. Then uninstall the plugin in Obsidian. [Update or remove the database setup](https://knifflig.github.io/osbase-cms/en/docs/how-to/update-or-remove-the-database-setup/) has the details.

## Development

```bash
npm install
npm run lint && npm run build && npm test
```

`npm run lint:obsidian` lints the repository the way the community directory's automated review does: its source-code scan, with only the root's dependencies installed, and its CSS lint for Obsidian 1.11.4's Chromium. It fails on the Errors that would block a release and on any warning; `scripts/release-check.sh` and CI run it. The web app lives on its own orphan branch [`webapp`](https://github.com/knifflig/osbase-cms/blob/webapp/README.md) with its own version, checks and `npm run lint:obsidian`; `main` holds only the web app it pins, in `pkg/webapp/`, a folder the review leaves out.

Releases come from pushes and one manual workflow, **Actions → Promote** (`promote.yml`, a `target` and a prerelease `tag`):

- **A push to `main`** (a merge too) publishes the plugin prerelease `<version>-pre.<n>` (`.github/workflows/release.yml`): `<version>` is the latest released version of `CHANGELOG.md`, its first dated heading `## [x.y.z] - YYYY-MM-DD` (`scripts/release-version.sh`; a version listed as unreleased, such as `## [Unreleased]` or `## [x.y.z] - Unreleased`, is never taken), `manifest.json` must have it, and `n` counts up. Once `<version>` is released, a push ends with a notice and releases nothing; for the next prerelease raise the version with `npm version patch` and date its section in `CHANGELOG.md` in the PR that releases it. Any other problem fails the run. The prerelease has `main.js` (the plain `npm ci && npm run build`), `styles.css` and `manifest.json` with the prerelease's version, so testers install it through BRAT.
- **The web app** (branch `webapp`) makes its own prereleases `webapp-<v>-pre.<n>` on every push there. **Promote, target `webapp`**, tag `webapp-<v>-pre.<n>`, turns one into the release `webapp-<v>` with the same files.
- **Promote, target `plugin`**, tag `<version>-pre.<n>`, turns a plugin prerelease into the release `<version>` with only the files Obsidian downloads, `manifest.json` as committed. It refuses unless `CHANGELOG.md` has a dated `## [<version>] - YYYY-MM-DD`, the pinned web app build is on the web app release `webapp-<v>` (else: promote the web app first), and `main.js` built again at that commit is the prerelease's byte for byte.
- **The pin:** `npm run webapp:pin <v>` downloads that web app release (or prerelease), checks its `.sha256`, and writes `pkg/webapp/webapp.json` (version and hash, which the build writes into `main.js`) and `pkg/webapp/status.css` (the status pages' stylesheet). `--zip FILE` pins a local zip. The plugin pins the web app, not the web app the plugin: the same `main.js` downloads from `webapp-<pinned version>` as a prerelease and from `webapp-<v>` once released, so promoting the web app needs no new pin and no new plugin prerelease.
- **The order:** merge (prerelease `1.1.1-pre.1`), Promote target `webapp` (`webapp-1.0.0-pre.1` → `webapp-1.0.0`), Promote target `plugin` (`1.1.1-pre.1` → `1.1.1`).

**The project website** is published by hand: **Actions → Website** (`pages.yml`, input `version`, a web app release or prerelease, 1.0.1 or later) downloads that release's `website-<v>.zip` from knifflig/osbase-cms, checks its `.sha256`, runs the zip's own publisher (`node export/publish.js <out> --images alt`, the docs site from the CMS named by the repository variables `OSBASE_SUPABASE_URL`, `OSBASE_SUPABASE_KEY` and `OSBASE_CMS_VAULT_ID`, the vault id in SupaBase Jump's settings) for this repository's Pages address, writes `osbase.json` (workflow and web app version) and deploys the folder to GitHub Pages (Settings → Pages → Source: GitHub Actions). It checks out nothing and runs no code of this repository, so it works unchanged in any repository. It has its own version (`# osBase CMS website workflow x.y.z` in its head, `WORKFLOW_VERSION`, `run-name` and a history), raised with every change and checked by `scripts/tests/test-website-workflow.sh`.

`npm run build` is the release build: it depends on committed files only, so `npm ci && npm run build` gives the released `main.js` byte for byte, which is how Obsidian's review checks it. `npm run build:dev` is the development build: it serves the website from `webapp/dist`, the build of this checkout's `./webapp` (a git worktree of the branch `webapp`, gitignored, made by `scripts/setup.sh`), and shows the commit in the settings.

`scripts/setup.sh` sets up a development session: Obsidian with SupaBase Jump and this plugin built from source, on the Crumb & Co vault, with its own vault id, the CMS site of that vault id, and its own website. It needs the credentials listed in `.env.example`. The [Deployment view](https://knifflig.github.io/osbase-cms/en/docs/architecture/deployment-view/) describes the environment. The [Quality requirements](https://knifflig.github.io/osbase-cms/en/docs/architecture/quality-requirements/) describe the tests. The web app has [its own README](https://github.com/knifflig/osbase-cms/blob/webapp/README.md).

osBase CMS follows semantic versioning. A breaking change to the settings, the properties or the public `cms_*` views gets a new major version. Each database version has its own setup SQL in `supabase/versions/`. **Show setup SQL** always gives you the latest one: it sets up a new database and updates an older one in place. The [CHANGELOG](CHANGELOG.md) lists every release.

## License and thanks

MIT, see [LICENSE](LICENSE). Found a bug or have an idea? [Open an issue](https://github.com/knifflig/osbase-cms/issues).

osBase CMS builds on [SupaBase Jump](https://github.com/brianstm/obsidian-supabase-jump) by Brians Tjipto (MIT). The photos in the example vault come from free photo libraries; each photo's media note names its photographer and licence.
