import { getLocale } from "next-intl/server";
import { LanguageSwitcher } from "@/components/language-switcher";

// Pages without their own slot match (the 404): links to the language homes.
export default async function DefaultLanguages() {
  return <LanguageSwitcher current={await getLocale()} />;
}
