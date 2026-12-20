# SupaBase CMS

**Write your website's pages and posts as notes in Obsidian, and your website shows them once you publish.**

Unofficial: not made by or affiliated with Supabase or Obsidian.

[User guide](docs/user-guide/home.md) · [Quick start](#quick-start) · [Report a bug](https://github.com/knifflig/obsidian-supabase-cms/issues)

![The posts of a baking blog in an Obsidian dashboard, with title, date, draft checkbox, tags, author, category and audience for each post](https://raw.githubusercontent.com/knifflig/obsidian-supabase-cms/main/docs/user-guide/_attachments/dashboard-posts-view.png)

## What you can do

- Write posts, pages and menus in Obsidian instead of logging in to a website editor.
- Keep a note as a draft until it's ready, or schedule it to go online on a set date.
- Give posts authors, categories, tags and your own groups, such as "beginner" and "expert".
- Add images with alternative text, captions and credits.
- Publish your site in more than one language.
- Rename a note without breaking links: old addresses lead to the new one.
- Write a book, course or series as one post with several pages.
- Find out in one click what keeps a note from going online.

## How it works

You write in Obsidian. [SupaBase Jump](https://github.com/brianstm/obsidian-supabase-jump), another plugin, copies your vault to your own Supabase project, an online database. Your website reads the published content from there.

SupaBase CMS doesn't build or host a website for you. You bring a website, or build one, that reads the content. There is no ready-made website template yet.

## Before you start

- **A Supabase account and project.** The free plan is enough to start. A larger site may need a paid plan.
- **SupaBase Jump**, set up and syncing your vault, with its option **Sync settings, themes and plugins** turned on. SupaBase CMS keeps its settings in your vault, and your database reads them from the synced copy.
- **Obsidian 1.13.2 or newer**, on desktop or mobile.
- **A website that reads the content.** Whoever builds it starts with [Read your content from a website](docs/user-guide/How-to%20guides/Read%20your%20content%20from%20a%20website.md).

![SupaBase Jump's settings with the option Sync settings, themes and plugins turned on](https://raw.githubusercontent.com/knifflig/obsidian-supabase-cms/main/docs/user-guide/_attachments/setup-jump-sync-settings.png)

## Quick start

SupaBase CMS is not in Obsidian's list of community plugins yet. Until it is, you install it with BRAT, a plugin that installs other plugins from GitHub. The tutorial [Set up SupaBase CMS](docs/user-guide/Tutorials/Set%20up%20SupaBase%20CMS.md) has every step in detail.

1. Install SupaBase Jump, run its database setup and turn on **Sync settings, themes and plugins**.
2. In Obsidian, open **Settings → Community plugins → Browse**, then install and enable BRAT.
3. In BRAT's settings, click **Add beta plugin**, paste `https://github.com/knifflig/obsidian-supabase-cms` and confirm. Then turn on SupaBase CMS under **Community plugins**.
4. Open **Settings → SupaBase CMS**. Under **Database**, click **Copy setup SQL**. In your Supabase project, open the **SQL Editor**, paste and click **Run**.
5. Run **SupaBase Jump: Sync now** from the command palette. Then click **Copy registration SQL** and run it in the SQL Editor too.
6. Under **Website**, give your site a title, and sync again.

It worked when the first line of the plugin's settings says `Connected vault:` with an ID, and the registration SQL returns a number. Next, follow [Publish your first post](docs/user-guide/Tutorials/Publish%20your%20first%20post.md).

![The SupaBase CMS settings: the line Sync plugin shows the connected vault, followed by Website, Pages, Content bases, Collections, Features and Logging](https://raw.githubusercontent.com/knifflig/obsidian-supabase-cms/main/docs/user-guide/_attachments/setup-settings-tab.png)

<details>
<summary>Install by hand instead of with BRAT</summary>

1. Download `main.js`, `manifest.json` and `styles.css` from the latest release on GitHub, or build them from this repository with `npm install && npm run build`.
2. Put them in your vault, in the folder `.obsidian/plugins/supabase-cms/`.
3. Restart Obsidian and turn on SupaBase CMS under **Settings → Community plugins**.

</details>

## Learn more

The [user guide](docs/user-guide/home.md) follows one example site, a small baking blog, from setup to a finished site.

- [Tutorials](docs/user-guide/Tutorials/Tutorials.md): three short lessons that set everything up.
- [How-to guides](docs/user-guide/How-to%20guides/How-to%20guides.md): one task each, such as scheduling a post or translating your site.
- [Reference](docs/user-guide/Reference/Reference.md): every command, setting, property and problem message.
- [Explanation](docs/user-guide/Explanation/Explanation.md): how your notes become a website, and what is public when.
- [Architecture](docs/user-guide/Architecture/Architecture.md): how SupaBase CMS is built, for developers.

## Works well with

These plugins are optional. **Settings → SupaBase CMS → Features** shows which ones you have.

- [Pretty Properties](https://github.com/anareaty/pretty-properties) shows a note's cover, banner and icon at the top of the note.
- [Front Matter Title](https://github.com/snezhig/obsidian-front-matter-title) shows each note's title instead of its file name.
- [Bases CMS](https://github.com/davidvkimball/obsidian-bases-cms) shows the dashboard as cards and lets you publish many notes at once.
- [Folder notes](https://github.com/LostPaul/obsidian-folder-notes) is needed for the optional feature Multipage content.

## Good to know

**Is my whole vault public?** No. Your whole vault is copied to your own Supabase project, but your website can only read published notes and the images they use. Drafts, scheduled and expired notes, folders and properties you haven't set up in the plugin stay private. Notes marked for members stay hidden from readers who aren't signed in.

**What does it send, and where?** SupaBase CMS itself makes no network requests. SupaBase Jump uploads your notes, attachments and this plugin's settings to your Supabase project. Your website reads the published content with your project's public key. There is no telemetry: logs stay in your vault and your own Supabase project, and nothing goes to the author.

**What does it change in my vault?** On first start it creates starter folders, a home page and three draft pages for the footer. Its buttons copy SQL and debug reports to your clipboard, and its commands create the notes you ask for.

**Does it cost anything?** The plugin is free. Supabase's free plan is enough to start.

**Does it work on my phone?** Yes. It runs on desktop and mobile.

**How do I remove it?** Click **Copy removal SQL** in the plugin's settings and run it in the SQL Editor. It removes the CMS from your database and leaves your notes and attachments alone. Then uninstall the plugin in Obsidian as usual. [Update or remove the database setup](docs/user-guide/How-to%20guides/Update%20or%20remove%20the%20database%20setup.md) has the details.

**Is it stable?** It is version 0.1, in development. Expect changes before 1.0.

## Support and feedback

Found a bug or have an idea? [Open an issue](https://github.com/knifflig/obsidian-supabase-cms/issues). For a bug, run **Copy debug report** and paste the result into the issue. It contains no secrets.

## For website builders and developers

- [Architecture](docs/user-guide/Architecture/Architecture.md): how the plugin and the database are built, and why, as an arc42 spec.
- [Building block view](docs/user-guide/Architecture/Building%20block%20view.md): the settings, properties and what the database offers a website.
- [Deployment view](docs/user-guide/Architecture/Deployment%20view.md) and [Quality requirements](docs/user-guide/Architecture/Quality%20requirements.md): the development environment and the tests.
- [Read your content from a website](docs/user-guide/How-to%20guides/Read%20your%20content%20from%20a%20website.md): the views and queries a website uses, with typed results in [supabase/types.ts](supabase/types.ts).

## License and credits

MIT. SupaBase CMS builds on [SupaBase Jump](https://github.com/brianstm/obsidian-supabase-jump) by Brians Tjipto (MIT), whose setup SQL is included as a test fixture in `supabase/fixtures/jump-setup.sql`.
