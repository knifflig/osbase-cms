# <div align="center">osBase CMS</div>

<div align="center">

**A realtime website editor, right in your Obsidian vault.**

<a href="https://github.com/knifflig/osbase-cms/releases">
  <img src="https://img.shields.io/github/v/release/knifflig/osbase-cms?style=for-the-badge&sort=semver&include_prereleases&label=LATEST&color=FA7416" alt="Latest release" />
</a>

</div>

<br />

![On the left, the journal of the example bakery Crumb & Co as cards in Obsidian, with cover photo, date, description, tags, status and authors. On the right, the same posts on the bakery's website.](assets/vault-and-website.png)

Write your pages, blog posts, menus and authors as notes, and mark each one as Draft, Scheduled or Published. [**SupaBase Jump**](https://community.obsidian.md/plugins/supabase-jump) copies them to your own Supabase project, and osBase CMS keeps them in order there.

With most tools that publish from Obsidian, editing a note doesn't change your website yet. Someone first has to publish the whole site again, often in steps made for developers, and until then visitors see the old version. osBase CMS skips that step. Your notes wait in a database, and your website reads them when a visitor opens a page. Fix a typo or schedule a post, and the site shows it as soon as Obsidian has synced.

osBase CMS comes with a website that does exactly that. It holds no content of its own and reads everything from your database when a visitor opens a page: texts, images, menus, languages and its look. **Show on website** shows it inside Obsidian while you write.

<div align="center">

**Note:** this is an unofficial plugin. It is not made by or affiliated with Supabase or Obsidian.

</div>

## Try the example

The branch [`mockups`](https://github.com/knifflig/osbase-cms/tree/mockups) holds a complete example vault: Crumb & Co, a small bakery with a journal, recipes, a baking course in several chapters, authors, categories, a German version and a members-only post. Check it out into an empty folder and open it in Obsidian to take the tour.

![The journal of Crumb & Co as cards in the osBase CMS dashboard in Obsidian: six posts, each with a cover photo, title, date, description, tags, status (Scheduled, Draft or Published), authors and category](assets/dashboard-cards.png)

## What you can do

- **Pages, posts and menus.** Notes in `pages` become your site's pages. Notes in a content folder, such as `content/posts`, become posts. You set up the header and footer menus in the plugin's settings, each with its **Orientation** (left, middle or right). Pages show no title of their own unless you turn on **Show page titles**: each page writes its heading, such as `# About us`, in the note. The footer ends with a small "Built with osBase CMS" reference; **Hide plugin reference** on the footer menu hides it. Both menus have a **Sign in** item for your readers' sign-in button: shown at the end of the header and hidden in the footer at first. Drag it to where you want it, or turn on **Hide**; it can't be deleted.
- **Drafts and schedules.** A draft stays private. Give a note a date in the future and it goes online then; give it an end date and it goes offline again.
- **Authors, categories and your own groups.** Link posts to collections such as authors, categories or "beginner" and "expert", and your website can list and filter by them.
- **Images.** Covers, alternative text, captions and credits, with image sizes filled in for you.
- **More than one language.** Translate a page or post and link the versions. Each language gets its own addresses and home page.
- **Links that keep working.** Rename or move a note and its old address leads to the new one.
- **Books, courses and series.** Write one post with several chapters, each on its own page.
- **Members only.** Mark a note for signed-in readers and everyone else won't see it.
- **See your website while you write.** **Show on website** shows the page of the note you are writing beside it in Obsidian, and an open page updates itself when you sync.
- **Checks.** **Check all content** tells you what keeps a note from going online and how to fix it.
- **Your own project.** Everything lives in your own Supabase project, and your website reads only what you published.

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

To install it by hand, download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/knifflig/osbase-cms/releases), put them in `<your vault>/.obsidian/plugins/osbase-cms/` and restart Obsidian.

### 3. Set up your database

1. Open **Settings → osBase CMS → Sync plugin**. Under **Database**, click **Show setup SQL**. Select all and copy it (Cmd+C on a Mac, Ctrl+C elsewhere).
2. In your Supabase project, open the **SQL Editor**, paste and click **Run**.
3. Run **SupaBase Jump: Sync now** from the command palette. Then click **Show registration SQL**, copy it and run it in the SQL Editor too.

You can run the setup again safely after an update.

### 4. Write

Under **Website**, give your site a title and sync again. If **Sync plugin** shows a badge with a check mark and the registration SQL returns a number, everything is connected. Then follow the tutorial [Publish your first post](https://knifflig.github.io/osbase-cms/en/start/publish-your-first-post).

## Using it

### The dashboard

**Create dashboard** makes `CMS.base`, a base with a view for each content folder and a **status** column. With [Bases CMS](https://github.com/davidvkimball/obsidian-bases-cms) installed, the views show cards with cover photos, and you can publish many notes at once.

### Commands

- **New note in…** creates a page, post or collection entry with the right properties.
- **New multipage post** and **New next chapter** start and continue a course or series.
- **New media note** adds alternative text, caption and credit to an image.
- **Check this note** and **Check all content** list problems and how to fix them.
- **Create dashboard** and **Repair dashboard**.
- **Autosetup** creates the folders, home page and starter pages you are missing: Contact, Imprint and Privacy policy in `pages/footer` for an empty footer menu, and About us for an empty header menu, before the menu's Sign in item.
- **Show on website** (also the globe in every note's header) shows the note's page of your website beside it or in its tab; **Switch this tab between note and website**, **Show on website beside the note** and **Open website** (the home page) go with it.
- **Show setup SQL**, **Show removal SQL** and **Show debug report** open a box to copy from.
- **Open log**.

### Website preview

**Show on website** shows the page of the note you are writing, the way your visitors see it. The globe in the header of every note does the same.

- **On a computer** the page opens beside the note, in a split on the right. The split stays open and follows the note you open next, and the note keeps the focus. A note you open from the file explorer, a link or the quick switcher, also while the page is selected, opens on the left, in the note's tab, or in a new tab next to it when that tab is pinned or you asked for a new tab (Cmd-click on a Mac, Ctrl-click elsewhere), and the page beside it shows it. Tabs you move next to the page yourself stay where they are. To show the page in the note's own tab instead, set **Settings → osBase CMS → Publishing → Show on website** to **In the same tab**; the globe then switches the tab between the note and its page. **Show on website beside the note** and **Switch this tab between note and website** do one or the other, whatever the setting says.
- **On a phone or tablet** the page always takes the note's tab, and the globe switches back and forth.
- The page's header says **osBase CMS Preview**; its tab shows the page's title.
- **Edit note**, in the page's header, opens the note of the page you are looking at, also after you followed a link on the website. With the page beside the note, the note opens in its tab. **Reload** loads the page again. On a computer, **Open in browser** (left of the two) opens the page in your browser, from the local preview server: the website on your computer, in preview mode, which works only while Obsidian runs. On a status page it opens the home page. With Previews off there is no local server, and a notice asks you to turn Previews on.
- **Open website** shows the home page in a tab of its own.

While SupaBase Jump is signed in, the page also shows your drafts, scheduled notes and notes for members: the plugin lends the website Jump's sign-in, so you don't sign in twice. While Jump is signed out, the page shows what a visitor sees, a note opens on the home page, and **Edit note** knows only the note you started from.

The preview needs SupaBase Jump, set up, connected and signed in, and the setup SQL run in your Supabase project. It reads from the Supabase project Jump syncs with, with the address and publishable key Jump already has, so there is nothing to enter. The core plugin Web viewer isn't needed.

Until all of that is in place, the preview shows **Set up your website**: a short checklist that checks each step as you go, shows only the step you're on, and has a button to do or open what it needs (install or turn on SupaBase Jump, open its settings, copy the setup SQL, run Autosetup). When every step is done, the website appears by itself. A note that isn't on your website, for example one outside the CMS folders or not synced yet, gets a page that says why and what to do. If the website can't load, for example while you're offline, the page says so and offers **Try again**. These pages look like the website itself, with the theme from **Publishing → Theme**, light or dark as Obsidian is, also while you use a custom app. With a custom app that can't be used, the checklist gets one more step, **Custom app works**, with the reason, **Check again** and **Use the app osBase CMS delivers**.

The settings start with the plugin's version. A test version also shows its commit, such as `Version: 1.0.3 50ebbf7`.

**Settings → osBase CMS → Publishing** holds the preview's settings, in two sections.

**Preview:**

- **Previews** is on by default. Turn it off if you don't want the preview: the globes and the preview commands go away, open previews close, and the website on your computer stops. The other settings of the section are hidden while it is off. Turn it on again to get everything back.
- **Show on website**: beside the note or in the same tab, as described above.
- **Address on this computer** (on a computer only) shows where the website runs on your computer. Select it, or copy it with the button next to it, to open the website in your browser.
- **Live update** lets open pages of your website update themselves after a sync. Turn it off to save requests on a busy site.

**App settings:**

- **Theme** sets the look of the app osBase CMS delivers: a **Preset** (Default, Mono, Forest, Ocean or Plum), **Density** and **Corner radius**. The Preset list also has **Obsidian's current look** and a **Theme: <name>** for each theme installed in your Obsidian: choosing one fills in the colours and fonts from that theme, for light and dark mode, and you can change them after.
  - **Colours** has an entry for each colour of the website, **Links** included; pick Default, one of 13 named colours, or Custom to enter any hex code (`#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`) or other CSS colour, such as `light-dark(#8c3b19, #e8a27c)` for light and dark mode, or use the colour picker.
  - **Fonts** picks a font for headings, text, code, and menus and buttons in a searchable list, each shown in its own font: fonts your readers already have, so visitors load nothing from elsewhere, and your own fonts. Turn on **Use custom fonts** to add one: **Upload a font** takes a `.woff2`, `.woff`, `.ttf` or `.otf` file of your vault (**Import** copies one from your device into the pages' attachments folder), which the website loads from your Supabase Storage like your images; **Font from a web address** takes a link to a `.woff2`, `.woff`, `.ttf` or `.otf` file (https; not a CSS file), which visitors then load from that website. **Add to fonts** names it and puts it in the list.
  - **Text size**, **Heading scale** and **Line length** set the size of the running text (14 to 22 px), how much larger each heading level is (1.125 to 1.333) and the longest line of text (50 to 90 characters).
  - **Custom CSS** is CSS you write in the settings or, with **From a file in the vault** on, a `.css` file of your vault of at most 256 KB, copied into the settings each time you change it. The database removes imports and addresses of other websites from it.

- **Use custom app** replaces the website app osBase CMS delivers with your own. Turn it on and enter the **Custom app repository**, the GitHub repository (`owner/name`) whose release of this plugin version has your app. With the switch off, or no repository entered, the app osBase CMS delivers is used. **Custom app status** shows a green badge when the release works, an orange one when it can't be used, with the reason, and a neutral one while it is checked. The check runs when you open the settings and after each change; the button next to it checks again.

A custom app has its own design: the theme doesn't apply to it. Live update and the theme apply to your published website, not only to the preview.

**The download.** The first time you show a page, the plugin downloads the website for its own version, `website-<version>.zip`, from this repository's GitHub release and checks it against the SHA-256 built into the plugin. With **Use custom app** set, it downloads the zip from that repository's release instead and checks it against the `.sha256` file next to it. It keeps the build outside your vault, so SupaBase Jump doesn't sync it: in your computer's cache folder (`osbase-cms/website` in `~/.cache`, `~/Library/Caches` or `%LOCALAPPDATA%`), or on a phone or tablet in the Obsidian app's cache folder. Only an Obsidian app that can't reach its cache folder gets it in the plugin's own folder, and SupaBase Jump syncs that one. After that no download is needed until you update the plugin. A new version downloads its own build and removes the builds that no vault on the device has used for 30 days.

On a computer, the plugin serves the build at `http://127.0.0.1` on a port between 47000 and 47999 that stays the same for each vault; **Address on this computer** under Publishing shows it. On a phone or tablet the page loads straight from the cache folder and runs apart from Obsidian, so its scripts can't reach Obsidian or SupaBase Jump. Before the first page, the plugin checks once that the website's scripts run that way on your device. Only if they don't do pages run without that separation until Obsidian restarts, and the log has a warning.

The website isn't tied to Obsidian. The same build runs on any static host; [app/README.md](app/README.md) says how to build and deploy it.

### Works well with

These plugins are optional. **Settings → osBase CMS → Other features** shows which ones you have.

- [Pretty Properties](https://github.com/anareaty/pretty-properties) shows a note's cover, banner and icon at the top of the note.
- [Front Matter Title](https://github.com/snezhig/obsidian-front-matter-title) shows each note's title instead of its file name.
- [Bases CMS](https://github.com/davidvkimball/obsidian-bases-cms) shows the dashboard as cards.
- [Folder notes](https://github.com/LostPaul/obsidian-folder-notes) is needed for multipage content.
- [JS Engine](https://github.com/mprojectscode/obsidian-js-engine-plugin) will be needed for **Enable JavaScript**, listed under Other features as coming in a later version.

## How it works

You write in Obsidian, and SupaBase Jump copies your vault to your Supabase project. The setup SQL of osBase CMS reads the synced notes and settings and keeps a set of views up to date: `cms_entries`, `cms_menus`, `cms_site` and the others. Your website reads the published content from those views with your project's public key.

The website in [`app/`](app) is one such reader. It is a static app with no content in it: in the browser it asks the database for the page at the address, the menus and the theme, and it listens for the database's change messages, so an open page updates itself after a sync. Signed-in members see members-only pages, and you see your drafts.

You can also build your own website on the views. [Read your content from a website](https://knifflig.github.io/osbase-cms/en/docs/how-to/read-your-content-from-a-website) shows the queries, and [supabase/types.ts](supabase/types.ts) has typed results. The template [obase-cms-starter](https://github.com/knifflig/obase-cms-starter) is another reader, for Next.js. It builds the whole site from your content, so a change shows up there only after the next build.

## Documentation

The documentation is this project's website, written with osBase CMS itself.

- [Start](https://knifflig.github.io/osbase-cms/en/start): three short lessons that set everything up.
- [How-to](https://knifflig.github.io/osbase-cms/en/docs/how-to): one task each, such as scheduling a post or translating your site.
- [Reference](https://knifflig.github.io/osbase-cms/en/docs/reference): every command, setting, property and problem message.
- [Explanation](https://knifflig.github.io/osbase-cms/en/docs/explanation): how your notes become a website, and what is public when.
- [Architecture](https://knifflig.github.io/osbase-cms/en/docs/architecture): how osBase CMS is built, for developers.

## Troubleshooting

**A note doesn't show up on the website.** Run **Check this note**. It tells you whether the note is a draft, scheduled, in a folder the plugin doesn't know or missing a property, and how to fix it.

**The Sync plugin badge has no check mark.** **Status** on the **Sync plugin** page says what is missing: SupaBase Jump isn't installed or connected, or **Sync settings, themes and plugins** is off.

**Something else is wrong.** Run **Show debug report**, copy it and paste it into an [issue](https://github.com/knifflig/osbase-cms/issues). It contains no secrets.

## Privacy and security

- Your whole vault is copied to your own Supabase project, but your website can read only published notes and the images they use. Drafts, scheduled and expired notes, and folders and properties you haven't set up, stay private. Notes for members stay hidden from readers who aren't signed in.
- SupaBase Jump does the uploading. osBase CMS itself uses the network only for the [website preview](#website-preview), listed under [Network use](#network-use).
- The plugin reads only the notes in its own folders (pages, content and collections), never the rest of your vault.
- It never reads your clipboard. It writes to it only when you click the copy button of **Address on this computer**. SQL, the debug report and log records open in a box where you select and copy them yourself.
- There is no telemetry. Logs stay in your vault and your own Supabase project.
- On first start the plugin creates starter folders, a home page, three draft pages for the footer (in `pages/footer`) and a draft About us page for the header. After that it creates only the notes you ask for.

## Network use

Obsidian asks plugins to list what they do on the network. osBase CMS uses it only for the [website preview](#website-preview):

- **Downloads the website from GitHub**, once per plugin version, the first time you show a page: `website-<version>.zip` from the release of this repository (`https://github.com/knifflig/osbase-cms/releases`), or from the repository set under **Use custom app**. While a custom app is in use, the plugin also downloads its release to check it each time you open the settings or change it. The zip of this repository must match the SHA-256 built into the plugin; a custom app's must match the `.sha256` file of its release. A custom app runs as it is, so set one only if you trust it.
- **Runs a local web server** on a computer while you show the website, on `127.0.0.1` only, on a port between 47000 and 47999. Nothing outside your computer can reach it. It stops when the plugin unloads or you turn **Previews** off.
- **Borrows SupaBase Jump's connection.** It reads Jump's Supabase address, publishable key and, while Jump is signed in, the current access token, and keeps them in memory only. It never reads Jump's refresh token or password, and stores and logs none of them. The access token reaches the website in the preview's address (never in `/config.json`), and the plugin passes on a new one shortly before the old one expires.
- **Asks your own Supabase project for the addresses of your notes** (`cms_note_paths`) and for the key your vault's site is registered under (`cms_site_key`), through SupaBase Jump's signed-in connection, so the preview finds your site, a note's page, and **Edit note** finds a page's note.
- **Lets the website in the preview talk to your Supabase project**, as it does for any visitor: pages, menus, theme and live updates, with your drafts while Jump is signed in.

SupaBase Jump syncs your vault as before. The plugin sends nothing else: no telemetry, no other hosts. The website loads its fonts from its own files, or from your Supabase Storage for a font file you added, and sets no cookies for visitors who aren't signed in. Only a font you add from a web address makes visitors load it from that website.

## Removing it

Click **Show removal SQL** in the plugin's settings, copy it and run it in the SQL Editor. It removes the CMS from your database and leaves your notes and attachments alone. Then uninstall the plugin in Obsidian as usual. [Update or remove the database setup](https://knifflig.github.io/osbase-cms/en/docs/how-to/update-or-remove-the-database-setup) has the details.

## Development

osBase CMS follows semantic versioning: a breaking change to the settings, the properties or the public `cms_*` views gets a new major version. The database setup carries its own schema version in `supabase/cms.sql`, and **Show setup SQL** always gives you the one that matches the plugin.

```bash
npm install
npm run lint && npm run build && npm test
```

`scripts/setup.sh` sets up the machine and a development session for the checked-out branch (`scripts/session.sh`): a real Obsidian with SupaBase Jump, BRAT and this plugin built from source, on the example vault `mockups` (Crumb & Co, seeded from a pinned commit of the `mockups` branch), synced under the session's own vault id to a development stack, registered as its own CMS site and served as its own web app. Several branches run side by side, one per worktree; `scripts/cleanup.sh` removes a session again. The vault is not in git. The [Deployment view](https://knifflig.github.io/osbase-cms/en/docs/architecture/deployment-view) and [Quality requirements](https://knifflig.github.io/osbase-cms/en/docs/architecture/quality-requirements) describe the environment and the tests.

### Releases

To release, raise the version with `npm version <x.y.z> --no-git-tag-version` (it updates `manifest.json` and `versions.json` too) and add a section for it to [`CHANGELOG.md`](CHANGELOG.md). Check the release locally with `scripts/release-check.sh`: it builds the release files and installs them through BRAT in a throwaway vault. Then push a tag with exactly the version: the workflow [Release](.github/workflows/release.yml) runs only on a pushed tag, builds the plugin and publishes the release with that section as its description.

### The project website

[`docs/`](docs) is the project website: a copy of the [obase-cms-starter](https://github.com/knifflig/obase-cms-starter) template, kept as a git subtree. It is built from the published content in Supabase, not from files in this repository. The workflow [Website](.github/workflows/docs.yml) builds it and publishes it on GitHub Pages. It runs only by hand: **Actions → Website → Run workflow**, with the field **branch** naming the branch to build (`main` by default). Run it after the content or `docs/` changes.

The template doesn't edit in realtime yet. The site shows the content as it was at the last build, so a changed note reaches the website only after the next run.

It needs, once:

- **Settings → Pages → Source: GitHub Actions.**
- Three repository variables (**Settings → Secrets and variables → Actions → Variables**): `DOCS_SUPABASE_URL`, `DOCS_SUPABASE_PUBLISHABLE_KEY` (the public key) and `DOCS_CMS_SITE` (the site's name in the CMS). Until all three are set, the workflow only prints a notice.
- A Supabase that GitHub's runners and visitors can reach, with the template's `cms-media` edge function for images ([its deploy guide](docs/docs/deploy.md)).
- The site's address in the CMS settings: `https://knifflig.github.io/osbase-cms` while the site is on GitHub Pages. The site is served under the path of that address.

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
