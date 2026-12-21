// The CMS site the tests read (the same E2E_* names as scripts/e2e-site.mjs, which writes the served config).
export const site = process.env.E2E_CMS_SITE ?? '';

export default function globalSetup(): void {
	if (!process.env.E2E_SUPABASE_URL || !process.env.E2E_SUPABASE_KEY || !site) throw new Error('Set E2E_SUPABASE_URL, E2E_SUPABASE_KEY and E2E_CMS_SITE for the e2e tests');
}
