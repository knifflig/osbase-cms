// Live updates over Supabase Realtime (supabase-js, its own chunk, loaded after the first paint). Joins the
// private topic cms:<vault id> for everyone and, while someone is signed in, cms-edit:<vault id> (Realtime's
// policy lets only the site's editors in; for anyone else the join fails quietly). A batch of changes
// (src/live/changes.ts) fetches the named pages again in the background (cms().pages.invalidate: the page
// on screen swaps without a flash, only when it changed), reloads the shell when a menu item changed, and
// tells listings which bases changed (src/live/bus.ts). After a joined channel dropped, the page on
// screen and the shell are fetched again as soon as it joins again, or when the window gets the focus.
import type { RealtimeChannel } from '@supabase/supabase-js';
import type { Supabase } from '@/auth/supabase';
import { cmsPath } from '@/boot/start';
import { borrowing } from '@/auth/borrowed';
import { getSupabase, type Cms } from '@/cms/client';
import { emitListingChange } from './bus';
import { asChange, createChangeQueue, touchesMenus, type Batch } from './changes';

/**
 * The contract's topics and event (src/cms/contract.ts publicTopic, editorTopic, topics.event), written
 * out again: importing them would keep them in the first page's chunk, where the contract module lives.
 * realtime.test.ts checks both agree.
 */
export const topics = { event: 'changed', public: (vaultId: string) => `cms:${vaultId}`, editor: (vaultId: string) => `cms-edit:${vaultId}` };

const DROPPED = new Set(['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED']);

export function applyBatch(cms: Cms, batch: Batch): void {
	cms.pages.invalidate(batch.all ? 'all' : batch.paths);
	if (touchesMenus(batch, cms.shell().menus.map((m) => m.path))) cms.reloadShell().catch(() => undefined);
	if (batch.all) emitListingChange('all');
	else if (batch.bases.length) emitListingChange(batch.bases);
}

export function connect(cms: Cms, win: Window = window, supabaseOf: () => Promise<Supabase> = getSupabase): () => void {
	const { vaultId } = cms.config;
	const queue = createChangeQueue((batch) => applyBatch(cms, batch));
	let stopped = false;
	let missed = false;
	// the channels that are joined now (a channel that never joined, e.g. cms-edit for a reader who is no
	// editor, is no drop)
	const joined = new Set<string>();
	const dropped = new Set<string>();
	let editor: RealtimeChannel | null = null;
	let pub: RealtimeChannel | null = null;
	let client: Supabase | null = null;

	const reload = () => {
		cms.pages.invalidate([cmsPath(win.location, win.document.baseURI, cms.config.router === 'hash')]);
		cms.reloadShell().catch(() => undefined);
	};

	/**
	 * A channel's status: a drop means changes may be missed; when it joins again, the page on screen and
	 * the shell are fetched again at once (and on focus while it stays down).
	 */
	const onStatus = (topic: string, status: string) => {
		if (stopped) return;
		if (status === 'SUBSCRIBED') {
			joined.add(topic);
			dropped.delete(topic);
			if (missed && !dropped.size) {
				missed = false;
				reload();
			}
		} else if (DROPPED.has(status) && joined.delete(topic)) {
			dropped.add(topic);
			missed = true;
		}
	};
	const join = (supabase: Supabase, topic: string) =>
		supabase
			.channel(topic, { config: { private: true } })
			.on('broadcast', { event: topics.event }, ({ payload }) => {
				const change = asChange(payload);
				if (change) queue.push(change);
			})
			.subscribe((status) => onStatus(topic, status));

	// the editors' topic follows the session (supabase-js's own auth events, also for a stored session)
	const syncEditor = (signedIn: boolean) => {
		if (!client || stopped) return;
		if (signedIn && !editor) editor = join(client, topics.editor(vaultId));
		else if (!signedIn && editor) {
			joined.delete(topics.editor(vaultId));
			dropped.delete(topics.editor(vaultId));
			void client.removeChannel(editor).catch(() => undefined);
			editor = null;
		}
	};

	const onFocus = () => {
		if (missed) reload();
	};

	let unsubscribeAuth: () => void = () => undefined;
	win.addEventListener('focus', onFocus);
	supabaseOf().then(
		(supabase) => {
			if (stopped) return;
			client = supabase;
			pub = join(supabase, topics.public(vaultId));
			// a lent sign-in (Obsidian's preview) is an editor's, and supabase-js has no auth client then
			if (borrowing()) syncEditor(true);
			else {
				const { data } = supabase.auth.onAuthStateChange((_event, session) => syncEditor(!!session));
				unsubscribeAuth = () => data.subscription.unsubscribe();
			}
		},
		() => {
			// supabase-js did not load (offline): the page stays as it is; focus reloads it later
			missed = true;
		},
	);

	return () => {
		stopped = true;
		queue.stop();
		unsubscribeAuth();
		win.removeEventListener('focus', onFocus);
		for (const channel of [pub, editor]) if (channel && client) void client.removeChannel(channel).catch(() => undefined);
	};
}
