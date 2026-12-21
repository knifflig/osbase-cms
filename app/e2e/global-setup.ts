// Writes dist/config.json (gitignored, never printed) for the preview server: the dev stack's URL and
// publishable key from the environment, and the CMS site the tests read.
import { writeFileSync } from 'node:fs';

export const site = process.env.CMS_E2E_SITE ?? 'crumb';

export default function globalSetup(): void {
	const supabaseUrl = process.env.CMS_E2E_URL ?? process.env.DOCS_SUPABASE_URL;
	const key = process.env.CMS_E2E_KEY ?? process.env.DOCS_SUPABASE_PUBLISHABLE_KEY;
	if (!supabaseUrl || !key) throw new Error('Set CMS_E2E_URL and CMS_E2E_KEY (or DOCS_SUPABASE_URL and DOCS_SUPABASE_PUBLISHABLE_KEY) for the e2e tests');
	writeFileSync(new URL('../dist/config.json', import.meta.url), JSON.stringify({ supabaseUrl, key, site }));
}
