// Analytics settings, inlined at build time (NEXT_PUBLIC_*, validated in env.ts). With the default
// provider "none" no analytics or consent code reaches the browser: instrumentation-client.ts imports
// nothing, and the layout renders no consent texts or privacy-settings button.
export type Provider = "none" | "plausible" | "umami";

export const analytics = {
  provider: (process.env.NEXT_PUBLIC_ANALYTICS_PROVIDER || "none") as Provider,
  siteId: process.env.NEXT_PUBLIC_ANALYTICS_SITE_ID,
  endpoint: process.env.NEXT_PUBLIC_ANALYTICS_ENDPOINT,
  scriptUrl: process.env.NEXT_PUBLIC_ANALYTICS_SCRIPT_URL,
  // whether the site asks for consent before loading analytics. The default is to ask; a site owner sets
  // "not-required" only after their own assessment of a cookieless provider (docs/development.md).
  consentRequired: process.env.NEXT_PUBLIC_ANALYTICS_CONSENT !== "not-required",
  respectGpc: process.env.NEXT_PUBLIC_ANALYTICS_RESPECT_GPC !== "false",
};

/** True when something on the site needs the visitor's consent, so the consent manager is active. */
export const consentManaged = analytics.provider !== "none" && analytics.consentRequired;
