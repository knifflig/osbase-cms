import type { AnalyticsAdapter } from "./types";

// Umami (cookieless, self-hosted or cloud): loads its tracker script. Client navigations are tracked by
// the script through the History API.
export const start: AnalyticsAdapter = ({ siteId, scriptUrl, endpoint }) => {
  if (!siteId || !scriptUrl) {
    throw new Error("Umami needs NEXT_PUBLIC_ANALYTICS_SITE_ID and NEXT_PUBLIC_ANALYTICS_SCRIPT_URL");
  }
  const script = document.createElement("script");
  script.defer = true;
  script.src = scriptUrl;
  script.dataset.websiteId = siteId;
  if (endpoint) script.dataset.hostUrl = endpoint;
  document.head.append(script);
};
