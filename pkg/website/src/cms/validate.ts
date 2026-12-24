// Everything that validates the CMS's answers and the config with zod (src/cms/schemas.ts, contract.ts):
// its own chunk, loaded through src/cms/validation.ts. Boot starts it beside the page's messages, which
// the first render waits for as well, so it costs the first paint no extra round trip, and zod stays out
// of the first page's JavaScript (.size-limit.js).
import type { Answer } from '@/boot/start';
import { bodyOf } from './rest';
import { parseAs, resolved, type Resolved } from './schemas';

export { parseConfig } from '@/boot/config';
export { loadShell } from './shell';

/** The answer of cms_resolve, validated. */
export function parseResolved(answer: Answer): Resolved {
	return parseAs('cms_resolve', resolved, bodyOf('cms_resolve', answer));
}
