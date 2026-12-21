/** The autosetup registry of complementary plugins and the Sync plugin page's state. */
import { describe, expect, it } from 'vitest';

describe('plugin autosetup and the sync state', () => {
	it('every plugin with an autosetup is a complementary plugin of a feature', async () => {
		const { PLUGIN_SETUPS, pluginSetup } = await import('../../src/features/setup/plugins');
		const { FEATURES } = await import('../../src/core/features');
		const ids = new Set(FEATURES.flatMap((f) => f.complements.map((p) => p.id)));
		for (const id of Object.keys(PLUGIN_SETUPS)) expect(ids.has(id)).toBe(true);
		expect(pluginSetup('pretty-properties')).toBeNull();
	});
	it('syncState: from not installed to connected', async () => {
		const { syncState, syncText } = await import('../../src/ui/settings/vault');
		const jump = { enabled: true, vaultId: 'v1', supabaseUrl: null, anonKey: null, syncConfig: true, email: null, deviceName: null, lastSync: null };
		expect([
			syncState({ ...jump, enabled: false }, false),
			syncState({ ...jump, enabled: false }, true),
			syncState({ ...jump, vaultId: null }, true),
			syncState({ ...jump, syncConfig: false }, true),
			syncState(jump, true),
		]).toEqual(['not-installed', 'not-enabled', 'not-set-up', 'no-settings-sync', 'connected']);
		expect(syncText('not-installed', jump)).toMatch(/^You can use the CMS in this vault right away/);
	});
	it('the Sync plugin badge: plus when SupaBase Jump is missing, plain on the way, check when connected', async () => {
		const { syncLamp } = await import('../../src/ui/settings/vault');
		expect(['not-installed', 'not-enabled', 'not-set-up', 'no-settings-sync', 'connected'].map((s) => syncLamp(s as never))).toEqual(['badge-plus', 'badge', 'badge', 'badge', 'badge-check']);
	});
});
