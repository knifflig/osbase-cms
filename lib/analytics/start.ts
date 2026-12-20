import { analytics } from "./config";
import type { AnalyticsAdapter } from "./types";

const adapters: Record<
  Exclude<typeof analytics.provider, "none">,
  () => Promise<{ start: AnalyticsAdapter }>
> = {
  plausible: () => import("./plausible"),
  umami: () => import("./umami"),
};

// Runs in the browser (instrumentation-client.ts), only when a provider is configured. A visitor's Global
// Privacy Control signal is a refusal; with consent required, nothing loads before the visitor agrees.
export async function startAnalytics() {
  const provider = analytics.provider;
  if (provider === "none") return;
  const gpc = (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl;
  if (analytics.respectGpc && gpc) return;
  const load = async () => (await adapters[provider]()).start(analytics);
  if (!analytics.consentRequired) return load();
  const { onConsent } = await import("@/lib/consent/manager");
  onConsent("analytics", load);
}
