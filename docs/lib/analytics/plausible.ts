import { init } from "@plausible-analytics/tracker";
import type { AnalyticsAdapter } from "./types";

// Plausible (cookieless, EU-hosted cloud or self-hosted CE), bundled first-party from npm: no script is
// loaded from another host; events go to the configured endpoint. Client navigations are tracked too.
export const start: AnalyticsAdapter = ({ siteId, endpoint }) => {
  if (!siteId) throw new Error("NEXT_PUBLIC_ANALYTICS_SITE_ID (the site's domain in Plausible) is not set");
  init({ domain: siteId, ...(endpoint && { endpoint }) });
};
