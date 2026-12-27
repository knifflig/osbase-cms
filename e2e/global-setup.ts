// The vault id of the CMS site the tests read: E2E_CMS_VAULT_ID, else the vaultId in the config
// e2e/prepare.mjs wrote for the served copy (dist-e2e/root/config.json). Fails early when that copy is
// missing (run npm run test:e2e).
import { existsSync, readFileSync } from 'node:fs';

const served = new URL('../dist-e2e/root/config.json', import.meta.url);

export const vaultId: string = process.env.E2E_CMS_VAULT_ID ?? (existsSync(served) ? ((JSON.parse(readFileSync(served, 'utf8')) as { vaultId?: string }).vaultId ?? '') : '');

export default function globalSetup(): void {
	if (!existsSync(served) || !vaultId) throw new Error('e2e: no site to test: run npm run test:e2e (it builds and writes dist-e2e with E2E_SUPABASE_URL, E2E_SUPABASE_KEY and E2E_CMS_VAULT_ID)');
}
