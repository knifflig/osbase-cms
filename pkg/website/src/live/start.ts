// Live updates: called once after the first page has painted (src/app/app.tsx). Off when the site's
// setting `live` is off (cms_shell). Supabase Realtime and its code load from their own chunk
// (src/live/realtime.ts), never with the first page. Returns the stop function.
import type { Cms } from '@/cms/client';

export function startLive(cms: Cms): () => void {
	let on = true;
	let stop: () => void = () => undefined;
	if (cms.shell().live) import('./realtime').then((m) => on && (stop = m.connect(cms)), () => undefined);
	return () => {
		on = false;
		stop();
	};
}
