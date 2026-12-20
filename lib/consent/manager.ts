import * as CookieConsent from "vanilla-cookieconsent";
import "vanilla-cookieconsent/dist/cookieconsent.css";

// The consent manager (vanilla-cookieconsent, MIT), loaded only when something needs consent
// (lib/analytics/config.ts, consentManaged). Its texts come from the server-rendered
// <script id="consent-texts"> in the page's language; the buttons to accept and to reject have equal
// weight, and nothing that needs consent loads before the visitor agrees.

export type ConsentTexts = {
  title: string;
  description: string;
  acceptAll: string;
  rejectAll: string;
  settings: string;
  save: string;
  close: string;
  necessaryTitle: string;
  necessaryDescription: string;
  analyticsTitle: string;
  analyticsDescription: string;
};

const waiting = new Map<string, Array<() => void>>();
let started: Promise<void> | undefined;

function texts(): ConsentTexts | null {
  const el = document.getElementById("consent-texts");
  return el?.textContent ? (JSON.parse(el.textContent) as ConsentTexts) : null;
}

function flush() {
  for (const [category, callbacks] of waiting) {
    if (!CookieConsent.acceptedCategory(category)) continue;
    waiting.delete(category);
    callbacks.forEach((cb) => cb());
  }
}

async function start(): Promise<void> {
  // instrumentation-client can run while the document is still loading
  if (document.readyState === "loading") {
    await new Promise((r) => document.addEventListener("DOMContentLoaded", r, { once: true }));
  }
  const t = texts();
  if (!t) return;
  const lang = document.documentElement.lang || "en";
  return CookieConsent.run({
    // the default hides the dialog from automated browsers (navigator.webdriver); off so end-to-end
    // and accessibility tests see what visitors see
    hideFromBots: false,
    guiOptions: {
      consentModal: { layout: "box", position: "bottom left", equalWeightButtons: true },
      preferencesModal: { layout: "box", equalWeightButtons: true },
    },
    categories: { necessary: { enabled: true, readOnly: true }, analytics: {} },
    onConsent: flush,
    onChange: flush,
    language: {
      default: lang,
      translations: {
        [lang]: {
          consentModal: {
            title: t.title,
            description: t.description,
            acceptAllBtn: t.acceptAll,
            acceptNecessaryBtn: t.rejectAll,
            showPreferencesBtn: t.settings,
          },
          preferencesModal: {
            title: t.settings,
            acceptAllBtn: t.acceptAll,
            acceptNecessaryBtn: t.rejectAll,
            savePreferencesBtn: t.save,
            closeIconLabel: t.close,
            sections: [
              { title: t.necessaryTitle, description: t.necessaryDescription, linkedCategory: "necessary" },
              { title: t.analyticsTitle, description: t.analyticsDescription, linkedCategory: "analytics" },
            ],
          },
        },
      },
    },
  });
}

/** Runs `callback` once the visitor has accepted `category` (now, or whenever they do). */
export function onConsent(category: string, callback: () => void) {
  waiting.set(category, [...(waiting.get(category) ?? []), callback]);
  started ??= start();
  void started.then(flush);
}

/** Opens the preferences again, so consent can be withdrawn as easily as it was given. */
export async function openPreferences() {
  started ??= start();
  await started;
  CookieConsent.showPreferences();
}
