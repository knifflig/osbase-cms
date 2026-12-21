// The live updates' extension point: called once after the first page has painted. This stub does
// nothing; the live package replaces this file (Realtime on cms:<site> through getSupabase(), then
// cms().pages.invalidate(paths) on a change), keeping the signature. Return a stop function.
import type { Cms } from '@/cms/client';

export function startLive(cms: Cms): () => void {
	void cms;
	return () => undefined;
}
