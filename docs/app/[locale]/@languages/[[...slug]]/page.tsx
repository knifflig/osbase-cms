import { LanguageSwitcher } from "@/components/language-switcher";
import { fromParams } from "@/lib/cms/paths";
import { paths, resolve, staticParams } from "@/lib/cms/queries";
import { requireLocale } from "@/lib/i18n/locale";

// The language switcher of the current address, as a parallel route: it sees the same params as the
// page, so it can link each language to this entry's translation (cms_entries.translations), or a
// list to the same list in the other languages.
export async function generateStaticParams() {
  return staticParams();
}

export default async function Languages({ params }: PageProps<"/[locale]/[[...slug]]">) {
  const locale = await requireLocale();
  const { slug = [] } = await params;
  const path = fromParams(locale, slug);
  const found = await resolve(path);
  return <LanguageSwitcher current={locale} currentPath={path} translations={await translationsOf(found)} />;
}

// An entry's translations come from the CMS; a list's are the same list (content base or collection) in
// the other languages.
async function translationsOf(found: Awaited<ReturnType<typeof resolve>>): Promise<Record<string, string>> {
  if (found.kind === "entry") return found.entry.translations ?? {};
  if (found.kind !== "listing") return {};
  const same = (await paths()).filter(
    (p) => p.kind === "listing" && p.area === found.area && p.base === found.base && p.lang !== found.lang,
  );
  return Object.fromEntries(same.map((p) => [p.lang, p.path]));
}
