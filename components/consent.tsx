import { getTranslations } from "next-intl/server";
import { consentManaged } from "@/lib/analytics/config";
import { PrivacySettingsButton } from "./privacy-settings-button";

// The consent manager's texts in the page's language, for lib/consent/manager.ts. Rendered only when
// something on the site needs consent; otherwise the page carries nothing consent-related.
export async function ConsentTexts() {
  if (!consentManaged) return null;
  const t = await getTranslations("Consent");
  const texts = {
    title: t("title"),
    description: t("description"),
    acceptAll: t("acceptAll"),
    rejectAll: t("rejectAll"),
    settings: t("settings"),
    save: t("save"),
    close: t("close"),
    necessaryTitle: t("necessaryTitle"),
    necessaryDescription: t("necessaryDescription"),
    analyticsTitle: t("analyticsTitle"),
    analyticsDescription: t("analyticsDescription"),
  };
  return (
    <script
      id="consent-texts"
      type="application/json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(texts).replace(/</g, "\\u003c") }}
    />
  );
}

/** The footer's way back into the consent choice; only when the consent manager is active. */
export async function PrivacySettings() {
  if (!consentManaged) return null;
  const t = await getTranslations("Shell");
  return <PrivacySettingsButton label={t("privacySettings")} />;
}
