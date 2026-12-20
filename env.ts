import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

// Typed, validated environment (pattern of Blazity's next-enterprise). The content comes from the CMS
// (CMS_SOURCE=supabase, the default: Supabase URL, publishable key and the site key CMS_SITE are needed)
// or from a JSON snapshot (CMS_SOURCE=fixture: CI and offline work; lib/cms/source.ts). Languages, the
// default language, the site's URL, menus and legal pages come from the CMS, not from variables.
const fixture = process.env.CMS_SOURCE === "fixture";
const required = <T extends z.ZodType>(schema: T) => (fixture ? schema.optional() : schema);

export const env = createEnv({
  server: {
    SITE_MODE: z.enum(["static", "server"]).default("static"),
    // signs the Flags Explorer's requests (server mode); 32 random bytes, base64url
    FLAGS_SECRET: z.string().min(32).optional(),
    CMS_SOURCE: z.enum(["supabase", "fixture"]).default("supabase"),
    // the site key in the CMS (cms_site.site), e.g. "dev"
    CMS_SITE: required(z.string().min(1)),
    // the snapshot CMS_SOURCE=fixture reads (default e2e/fixtures/cms/demo.json)
    CMS_FIXTURE: z.string().optional(),
    // time zone for formatted dates; fixed so output does not depend on the building machine
    SITE_TIME_ZONE: z.string().optional(),
  },
  client: {
    NEXT_PUBLIC_SUPABASE_URL: required(z.url()),
    // the publishable key; a legacy anon key works here too
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: required(z.string().min(1)),
    // the cms-media edge function, when not at <NEXT_PUBLIC_SUPABASE_URL>/functions/v1/cms-media; build time
    NEXT_PUBLIC_CMS_MEDIA_URL: z.url().optional(),
    // visitor analytics, off unless a provider is set (docs/development.md, "Privacy"); build time
    NEXT_PUBLIC_ANALYTICS_PROVIDER: z.enum(["none", "plausible", "umami"]).default("none"),
    NEXT_PUBLIC_ANALYTICS_SITE_ID: z.string().optional(),
    NEXT_PUBLIC_ANALYTICS_ENDPOINT: z.url().optional(),
    NEXT_PUBLIC_ANALYTICS_SCRIPT_URL: z.url().optional(),
    NEXT_PUBLIC_ANALYTICS_CONSENT: z.enum(["required", "not-required"]).default("required"),
    NEXT_PUBLIC_ANALYTICS_RESPECT_GPC: z.enum(["true", "false"]).default("true"),
  },
  experimental__runtimeEnv: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_CMS_MEDIA_URL: process.env.NEXT_PUBLIC_CMS_MEDIA_URL,
    NEXT_PUBLIC_ANALYTICS_PROVIDER: process.env.NEXT_PUBLIC_ANALYTICS_PROVIDER,
    NEXT_PUBLIC_ANALYTICS_SITE_ID: process.env.NEXT_PUBLIC_ANALYTICS_SITE_ID,
    NEXT_PUBLIC_ANALYTICS_ENDPOINT: process.env.NEXT_PUBLIC_ANALYTICS_ENDPOINT,
    NEXT_PUBLIC_ANALYTICS_SCRIPT_URL: process.env.NEXT_PUBLIC_ANALYTICS_SCRIPT_URL,
    NEXT_PUBLIC_ANALYTICS_CONSENT: process.env.NEXT_PUBLIC_ANALYTICS_CONSENT,
    NEXT_PUBLIC_ANALYTICS_RESPECT_GPC: process.env.NEXT_PUBLIC_ANALYTICS_RESPECT_GPC,
  },
  emptyStringAsUndefined: true,
});
