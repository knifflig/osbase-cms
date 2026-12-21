# Deploy

## Static (default)

```bash
npm run build
```

`out/` is the whole site: HTML, JavaScript, CSS and assets. Upload it to any static host (an object storage bucket, Cloudflare Pages, Netlify, GitHub Pages, nginx). Pages are rendered at build time with the Supabase content of that moment: publish new content by building again. Each build first deletes Next.js's fetch cache (`.next/cache/fetch-cache`), so it never reuses an older build's CMS answers. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `CMS_SITE` to the values of your production CMS before you build, and leave `CMS_SOURCE` unset; everything else comes from the CMS ([Content from the CMS](development.md#content-from-the-cms)). Images need the `cms-media` edge function on your Supabase; otherwise pages show alt text ([Images](#images)).

What the host serves:

- Every page is a folder with `index.html` (`/en/` is `out/en/index.html`), because the site uses trailing slashes. Hosts serve that without configuration.
- `/` is `out/index.html`: an instant redirect (meta refresh) to the default language, with links to every language. The build also writes a redirect page for each old address from the CMS (`cms_redirects`) and for each language without a home page of its own (to the home the CMS names for it). `out/_redirects` lists them with their HTTP status, 301 for old addresses and 302 for language homes, for hosts that read that file (Netlify, Cloudflare Pages). On those hosts, add the line `/ /<default-language>/ 301` to it yourself.
- Addresses that do not exist: the host should serve `out/404.html`. Configure it as the error page if your host does not do this itself.

A site under a path of its host, such as a GitHub Pages project site, gets that path from its URL in the CMS: with `https://<owner>.github.io/<repository>` there, links, assets, redirect pages, `_redirects`, the sitemap and `robots.txt` carry `/<repository>`. The path is read at build time, like the languages: changing it takes a new build.

## Server

```bash
SITE_MODE=server npm run build
SITE_MODE=server npm start
```

A Node.js server (Node 20.9 or newer) with the same variables, plus `FLAGS_SECRET` if you use the Flags Explorer ([Feature flags](development.md#feature-flags)). Pages are prerendered where they can be, the rest per request. `/` answers 308 to the default language; addresses without a trailing slash answer 308 to the one with it (`/api/health` → `/api/health/`). Content changes show after a few minutes without a build; languages, the default language and the site's URL need a new build. An address the CMS does not know is a 404; the first request for one may get a "soft 404" instead (status 200, marked `noindex`), because the response has started before the CMS answers (Next.js docs, `loading.js`, "Status codes").

## Images

Pages load CMS images through the `cms-media` edge function, which comes with this template (`supabase/functions/cms-media/`). The function serves only files that the CMS lists in its `cms_media` view, and reads them from the CMS's private bucket. Both site modes need it.

If the function is missing, the build still succeeds and prints one warning:

```text
cms-media: <address> does not answer (…); pages show alt text instead of images. …
```

Pages then show alt text for every image from the private bucket. The build checks only when Supabase is configured (fixture builds skip the check) and the CMS has a published image.

The function needs:

- `SUPABASE_URL` and `SUPABASE_ANON_KEY` in its environment. Self-hosted Supabase's edge runtime provides both. It needs no service key; do not give it one.
- JWT verification turned off for it, because a browser sends no token with an `<img>`. In the self-hosted Docker setup, set `FUNCTIONS_VERIFY_JWT=false` in its `.env`. That turns verification off for every function. If other functions need a JWT, use a main router that exempts only `cms-media`; `scripts/devstack/functions-main.ts` is an example.

To install it on self-hosted Supabase, you need this template's repository and your Supabase's Docker folder, the one with `docker-compose.yml` (`<supabase-docker>` below). Keep the official main router in `volumes/functions/main/`.

1. Copy the function next to it and restart the functions service:

   ```bash
   cp -r supabase/functions/cms-media <supabase-docker>/volumes/functions/
   cd <supabase-docker> && docker compose restart functions
   ```

   If you changed `FUNCTIONS_VERIFY_JWT`, run `docker compose up -d functions` instead: `restart` does not read `.env` again.

2. Find the key of a published image:

   ```bash
   curl "<NEXT_PUBLIC_SUPABASE_URL>/rest/v1/cms_media?kind=eq.image&select=key&limit=1" \
     -H "apikey: <NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY>"
   ```

   It prints `[{"key":"…"}]`, or `[]` if the CMS has no published image yet.

3. Ask the function for that key. If a path segment of the key has characters such as spaces or `#`, URL-encode that segment.

   ```bash
   curl -I "<NEXT_PUBLIC_SUPABASE_URL>/functions/v1/cms-media/<key>"
   ```

   You should get `200` with the image's `Content-Type`. If you get `404` for this key, check that the folder is in place and restart the functions service. `401` means JWT verification is still on.

If the function runs at another address than `<NEXT_PUBLIC_SUPABASE_URL>/functions/v1/cms-media`, set `NEXT_PUBLIC_CMS_MEDIA_URL` to that address before you build.

Images are resized only where Storage's image transformations run (the imgproxy container in the Docker setup). Without them, images are served at full size.

Managed Supabase (supabase.com) is not supported yet: images will not load there.

## Dev stack

`scripts/devstack.sh deploy` (static) or `scripts/devstack.sh deploy --server`, see [development.md](development.md).
