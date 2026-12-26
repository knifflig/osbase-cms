// The app's validated config: the contract's appConfig (src/cms/contract.ts). `router: "hash"` puts the
// address in the fragment (#/en/post), for hosts or embeddings that cannot serve index.html for every
// path; the default is the History API.
import * as z from 'zod/mini';
import { appConfig } from '@/cms/contract';
import type { Naming } from '@/cms/naming';

export const config = appConfig;
/** config.json (or the preview's fragment) and the names of the CMS's API, chosen once per load (src/cms/naming.ts). */
export type Config = z.infer<typeof config> & { naming: Naming };

/** The config, or an error whose message names what is wrong (shown on the page, never the key). */
export function parseConfig(raw: unknown, naming: Naming): Config {
	const result = config.safeParse(raw);
	if (!result.success) {
		const fields = result.error.issues.map((i) => i.path.join('.') || '(config)').join(', ');
		throw new ConfigError(`config.json is not valid: check ${fields}`);
	}
	try {
		new URL(result.data.supabaseUrl);
	} catch (cause) {
		throw new ConfigError('config.json is not valid: supabaseUrl is not a URL', { cause });
	}
	return { ...result.data, supabaseUrl: result.data.supabaseUrl.replace(/\/+$/, ''), naming };
}

export class ConfigError extends Error {
	override name = 'ConfigError';
}
