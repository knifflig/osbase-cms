# Crumb & Co: the osBase CMS example vault

This branch holds Crumb & Co, a small bakery website that uses every feature of osBase CMS. It is the source for the user tour, the README image and the screenshots in the docs.

The branch is only the seed. The working copy lives in Supabase: development helpers on `main` never read this branch. They use a local copy that SupaBase Jump syncs from Supabase (`DEV_VAULT=mockups node scripts/dev-vault.mjs …`).

## Create the vault from scratch

1. Check out this branch into an empty folder and open the folder as a vault in Obsidian.
2. Install SupaBase Jump and the osBase CMS plugin, sign in to SupaBase Jump, turn on **Sync settings, themes and plugins**, and push the vault as SupaBase Jump vault `crumb-and-co`.
3. Run the setup SQL from the plugin's settings once, then register the site in the SQL Editor:

   ```sql
   select cms.register_site('crumb-and-co', 'crumb');
   ```

4. Run **Check all content**. It should find no problems, and `cms_issues` should have no rows for the site `crumb`.

After that, change the example in the synced vault and bring the changes back to this branch when they should become the new seed.

## Photos

The photos are free-licensed. Each media note in `collections/media` names the photographer, the licence and the source page.

## Logos

The two logos in `pages/_attachments` are drawn for this example: `logo_non_wordmark.svg` (the loaf, which the settings use as the logo, with the name next to it) and `logo_wordmark.svg` (the name as a wordmark: point **Website → Logo → Path** at it and turn **Wordmark** on to try it).
