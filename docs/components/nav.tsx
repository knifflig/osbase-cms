import { getTranslations } from "next-intl/server";
import { HEADER_MENU, menuTree } from "@/lib/cms/menu";
import { toUrl } from "@/lib/cms/paths";
import { menu } from "@/lib/cms/queries";
import { DesktopNav } from "@/components/site/desktop-nav";
import { MenuTree } from "@/components/site/menu-tree";

// The CMS's header menu (cms_menus, key "header") in the page's language, and nothing else; an item that leads
// to a page in another language says so with hreflang. In the bar: the top level, with a panel for an
// item's children (components/site/desktop-nav.tsx); in the mobile sheet (`vertical`): the whole tree
// (components/site/menu-tree.tsx).
export async function Nav({ lang, vertical = false }: { lang: string; vertical?: boolean }) {
  const [t, rows] = await Promise.all([getTranslations("Shell"), menu(lang, HEADER_MENU)]);
  const items = menuTree(rows, toUrl);
  if (!vertical) return <DesktopNav items={items} label={t("mainNav")} external={t("externalLink")} />;
  return <MenuTree items={items} label={t("mainNav")} external={t("externalLink")} />;
}
