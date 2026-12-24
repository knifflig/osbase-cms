import { describe, expect, it, vi } from 'vitest';
import { sessionKey } from '@/boot/start';
import { config, crumbShell } from '@/test/cms';
import { getSupabase, initCms } from './client';

const createClient = vi.fn<(url: string, key: string, options: unknown) => object>(() => ({}));
vi.mock('@supabase/supabase-js', () => ({ createClient }));

describe('getSupabase', () => {
	it('stores the session under the key the boot script reads (the full origin), once', async () => {
		initCms(config, crumbShell());
		await getSupabase();
		await getSupabase();
		expect(createClient).toHaveBeenCalledTimes(1);
		const options = createClient.mock.calls[0]?.[2] as { auth: { storageKey: string } };
		expect(options.auth.storageKey).toBe(sessionKey(config.supabaseUrl));
	});
});
