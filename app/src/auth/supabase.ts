// supabase-js for this site, made once by getSupabase (src/cms/client.ts): its own chunk with supabase-js,
// the session key the boot script reads (src/boot/start.ts sessionKey) and the storage that writes nothing
// before someone signs in (src/auth/storage.ts).
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Config } from '@/boot/config';
import { sessionKey } from '@/boot/start';
import { authStorage } from './storage';

export function createSupabase(config: Pick<Config, 'supabaseUrl' | 'key'>): SupabaseClient {
	return createClient(config.supabaseUrl, config.key, {
		auth: { persistSession: true, autoRefreshToken: true, storageKey: sessionKey(config.supabaseUrl), storage: authStorage(config.supabaseUrl) },
	});
}
