import { rmSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import createNextIntlPlugin from "next-intl/plugin";
import "./env"; // validates the environment at build time
import { loadSiteSettings } from "./lib/cms/languages";
import { probeMedia } from "./lib/cms/media-probe";
import { basePathOf } from "./lib/site/base-path";

// One code base, two ways to run it (docs/architecture.md):
//   SITE_MODE=static (default) -> `next build` writes a static site to out/, hosted anywhere.
//   SITE_MODE=server           -> `next build && next start`, rendered on a Node server.
// Cache Components and Partial Prefetching are not supported with static exports (Next.js docs,
// guides/static-exports), so they are on in server mode only. Files ending in .server.ts(x) (route
// handlers that need a request) are routes in server mode only: in static mode they would fail the export.
// Files ending in .static.ts are routes in static mode only: route handlers there need
// `dynamic = "force-static"`, which Cache Components rejects (sitemap, robots, later feeds).
const mode = process.env.SITE_MODE ?? "static";
if (mode !== "static" && mode !== "server") {
  throw new Error(`SITE_MODE must be "static" or "server", not "${mode}"`);
}
const server = mode === "server";

// The site's languages, default language and public URL come from the CMS (cms_site), read once here
// and inlined as build-time constants (CMS_LOCALES, CMS_DEFAULT_LOCALE, CMS_SITE_URL), because client
// code (next-intl's Link) needs them too. Changing them in the CMS takes a new build, in both modes.
export default async function config(phase: string): Promise<NextConfig> {
  // A build reads the CMS as it is now. Next.js keeps the fetch responses of a build in
  // .next/cache/fetch-cache (everywhere but Vercel) and a static build never revalidates them, so a later
  // build would publish the old content: they go before each build (this runs before any page renders).
  if (phase === PHASE_PRODUCTION_BUILD)
    rmSync(join(process.cwd(), ".next/cache/fetch-cache"), { recursive: true, force: true });
  const [site, mediaBase] = await Promise.all([loadSiteSettings(), probeMedia()]);
  // a site URL with a path (https://owner.github.io/repo) puts the site under that path (lib/site/base-path.ts)
  const basePath = basePathOf(site.siteUrl);

  const nextConfig: NextConfig = {
    output: server ? undefined : "export",
    ...(basePath && { basePath }),
    cacheComponents: server,
    partialPrefetching: server,
    pageExtensions: server
      ? ["server.tsx", "server.ts", "tsx", "ts"]
      : ["static.tsx", "static.ts", "tsx", "ts"],
    // /en/ is written as out/en/index.html, which every static host serves; same URLs in server mode
    trailingSlash: true,
    // CMS images come from the cms-media edge function, one width per srcset entry (lib/media/cms-loader.ts);
    // widths capped at 1920 (self-hosted imgproxy allows 2000 by default)
    images: {
      loader: "custom",
      loaderFile: "./lib/media/cms-loader.ts",
      deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    },
    env: {
      SITE_MODE: mode,
      CMS_BASE_PATH: basePath,
      CMS_LOCALES: site.locales.join(","),
      CMS_DEFAULT_LOCALE: site.defaultLocale,
      CMS_SITE_URL: site.siteUrl ?? "",
      // the cms-media function's address, "" when it did not answer at build time (lib/cms/media-probe.ts)
      CMS_MEDIA_URL: mediaBase,
    },
    // old addresses without a language prefix (a static export writes them to _redirects instead)
    ...(server && {
      redirects: async () =>
        site.unprefixedRedirects.map((r) => ({
          // `source` is a path pattern: characters with a meaning there are escaped
          source: r.from_path.replace(/[()[\]{}?*+:\\]/g, "\\$&"),
          destination: `${r.to_path}/`,
          permanent: true,
        })),
    }),
    experimental: {
      // a 404 page for addresses outside every root layout ((root) and [locale])
      globalNotFound: true,
    },
    turbopack: {
      // this folder is the project, also inside the plugin's repository (docs/, with its own lockfile)
      root: process.cwd(),
      // CMS reads and the template's star count: cached with "use cache" in server mode, plain in static
      // mode (lib/cms/cache.*.ts, lib/github/cached.*.ts)
      resolveAlias: {
        "@/lib/cms/cache": server ? "./lib/cms/cache.server.ts" : "./lib/cms/cache.static.ts",
        "@/lib/github/cached": server ? "./lib/github/cached.server.ts" : "./lib/github/cached.static.ts",
      },
      rules: {
        "*.css": {
          loaders: ["@tailwindcss/turbopack"],
          as: "*.css",
        },
      },
    },
  };

  return createNextIntlPlugin("./i18n/request.ts")(nextConfig);
}
