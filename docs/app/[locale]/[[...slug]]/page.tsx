import type { Metadata } from "next";
import NextLink from "next/link";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import type { WebSite } from "schema-dts";
import { EntryView } from "@/components/cms/entry-view";
import { LanguageHome } from "@/components/cms/language-home";
import { ListingView } from "@/components/cms/listing-view";
import { JsonLd } from "@/components/json-ld";
import { fromParams, listingTitle, toUrl } from "@/lib/cms/paths";
import { resolve, siteFor, staticParams } from "@/lib/cms/queries";
import { mediaUrl } from "@/lib/cms/media-url";
import { alternates, siteUrl } from "@/lib/i18n/alternates";
import { requireLocale } from "@/lib/i18n/locale";
import { withBase } from "@/lib/site/base-path";

// Every CMS address: /<lang>/<slug…> asks cms_resolve what is there (an entry, a listing, a redirect)
// and renders it. A static build writes every address in cms_paths and cms_redirects; server mode
// renders others on request (cached, lib/cms/cache.server.ts).
export async function generateStaticParams() {
  return staticParams();
}

async function lookup(params: PageProps<"/[locale]/[[...slug]]">["params"]) {
  const locale = await requireLocale();
  const { slug = [] } = await params;
  const path = fromParams(locale, slug);
  return { locale, slug, path, found: await resolve(path) };
}

export async function generateMetadata({ params }: PageProps<"/[locale]/[[...slug]]">): Promise<Metadata> {
  const { locale, slug, path, found } = await lookup(params);
  if (found.kind === "entry") {
    const e = found.entry;
    const image = e.og_image ?? e.cover;
    const row = found.media.find((m) => m.key === image);
    const url = row ? mediaUrl(row) : null;
    return {
      title: e.meta_title || e.title,
      description: e.description ?? e.excerpt ?? undefined,
      alternates: alternates(e.path, e.lang, e.translations, e.canonical),
      robots: e.noindex || !e.published ? { index: false } : undefined,
      openGraph: { title: e.meta_title || e.title, ...(url && { images: [url] }) },
    };
  }
  if (found.kind === "listing") {
    return {
      title: listingTitle(found),
      description: found.description ?? undefined,
      alternates: alternates(path, locale),
    };
  }
  if (found.kind === "redirect") return { robots: { index: false } };
  if (found.kind === "not-found" && slug.length === 0) {
    const site = await siteFor(locale);
    return {
      title: { absolute: site.title ?? "" },
      description: site.description ?? undefined,
      alternates: alternates(path, locale),
    };
  }
  return {};
}

export default async function CmsPage({ params }: PageProps<"/[locale]/[[...slug]]">) {
  const { locale, slug, found } = await lookup(params);
  switch (found.kind) {
    case "entry":
      return (
        <>
          {slug.length === 0 && <WebSiteJsonLd lang={locale} />}
          <EntryView entry={found.entry} links={found.links} media={found.media} />
        </>
      );
    case "listing":
      return (
        <ListingView
          area={found.area}
          base={found.base}
          lang={found.lang}
          path={fromParams(locale, slug)}
          title={listingTitle(found)}
          description={found.description}
        />
      );
    case "redirect": {
      // 301 (an old address): permanent, 308 in server mode; 302 (a language without its own home page,
      // for now): temporary, 307 (a response that has started streaming before the CMS answered becomes a
      // meta refresh instead, like the soft 404). A static export has no status codes: an instant meta
      // refresh, for a permanent one with a canonical link, and a plain link; out/_redirects has the real
      // codes for hosts that read it.
      const target = toUrl(found.to_path);
      const permanent = found.status === 301;
      if (process.env.SITE_MODE === "server") (permanent ? permanentRedirect : redirect)(target);
      return (
        <>
          <meta httpEquiv="refresh" content={`0;url=${withBase(target)}`} />
          {permanent && <link rel="canonical" href={withBase(target)} />}
          <p className="page-width py-(--space-section)">
            <NextLink href={target} className="underline">
              {target}
            </NextLink>
          </p>
        </>
      );
    }
    case "not-found":
      // a language whose reader may read no home page at all (cms_site.home_path null) still gets one
      if (slug.length === 0) {
        return (
          <>
            <WebSiteJsonLd lang={locale} />
            <LanguageHome lang={locale} />
          </>
        );
      }
      notFound();
    default:
      // login-required: members-only notes need a signed-in reader (not built yet)
      notFound();
  }
}

async function WebSiteJsonLd({ lang }: { lang: string }) {
  const site = await siteFor(lang);
  const base = siteUrl();
  const website: WebSite = {
    "@type": "WebSite",
    name: site.title ?? undefined,
    description: site.description ?? undefined,
    inLanguage: lang,
    ...(base && { url: new URL(toUrl(`/${lang}`).slice(1), base).toString() }),
  };
  return <JsonLd data={{ "@context": "https://schema.org", ...website }} />;
}
