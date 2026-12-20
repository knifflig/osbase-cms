import { flag } from "flags/next";
import { envBoolean, envVariant } from "@/lib/flags/env-adapter";

// Feature flags (Flags SDK, https://flags-sdk.dev). Each flag is decided from an environment variable
// (lib/flags/env-adapter.ts): FLAG_TEMPLATE_LINK, FLAG_DEV, FLAG_SITE_BANNER. Read flags with getFlag() from
// lib/flags/get.ts, which works in both site modes. The Flags Explorer lists every flag exported here.

export const templateLink = flag<boolean>({
  key: "template-link",
  description: "Show the link to the obase-cms-starter template (GitHub, with its stars) in the footer",
  defaultValue: true,
  options: [
    { label: "Hidden", value: false },
    { label: "Shown", value: true },
  ],
  decide: () => envBoolean("template-link") ?? true,
});

// One switch for the developer aids. For now: an icon in the footer that links /status (the Supabase
// connection report).
export const dev = flag<boolean>({
  key: "dev",
  description: "Show the developer aids: the link to /status (the Supabase connection report) in the footer",
  defaultValue: false,
  options: [
    { label: "Off", value: false },
    { label: "On", value: true },
  ],
  decide: () => envBoolean("dev") ?? false,
});

export const siteBannerVariants = ["off", "info", "warning"] as const;
export type SiteBanner = (typeof siteBannerVariants)[number];

export const siteBanner = flag<SiteBanner>({
  key: "site-banner",
  description: "A banner above every page: off, info or warning",
  defaultValue: "off",
  options: [...siteBannerVariants],
  decide: () => envVariant("site-banner", siteBannerVariants) ?? "off",
});
