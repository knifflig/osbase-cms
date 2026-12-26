// Share links (API 2.1+): `/<path>?share=<token>` or `/<path>#share=<token>` (a fragment never reaches a
// server or its logs; hash mode: `#/<path>?share=<token>`) opens a draft its owner shared. The token is taken out
// of the address bar at once (replaceState) and kept in memory only, so it is never stored, bookmarked
// from the bar or sent as a Referer. While it is held, pages are read with cms_shared(p_token, p_path);
// an address the share does not cover (another note, an expired token) is read with cms_resolve as usual.
// A shared answer is marked `shared: true`: the head manager sets noindex, the preview banner shows.
// Own code: the share is a CMS function (supabase/versions/cms.v5.sql, cms_shared); nothing upstream reads it.
import { vaultArg } from '@/cms/naming';
import type { Config } from '@/boot/config';
import type { Answer } from '@/boot/start';
import { rpc } from '@/cms/rest';
import { inDocument } from '@/boot/start';
import { takeAuthReturn } from './storage';

const PARAM = /([?&])share=([^&#]*)&?/;

/**
 * The share token of the address, removed from it: history mode: the query, else a fragment that is not a
 * route (`#share=`); hash mode: the hash route's query (`#/en/post?share=`).
 */
export function takeShareToken(win: Pick<Window, 'location' | 'history'>, hashMode: boolean): string | null {
	const { search, hash } = win.location;
	const inHash = hashMode || (!PARAM.test(search) && !hash.startsWith('#/'));
	const part = inHash ? hash.replace(/^#(?!\/)/, '#&') : search;
	const match = PARAM.exec(part);
	if (!match) return null;
	let token: string;
	try {
		token = decodeURIComponent(match[2] ?? '');
	} catch {
		// a malformed escape: the token as it is (cms_shared answers not-found for a wrong one)
		token = match[2] ?? '';
	}
	let rest = part.replace(PARAM, (_all, lead: string) => lead).replace(/[?&]$/, '');
	if (inHash) rest = rest.replace(/^#&/, '#').replace(/^#$/, '');
	win.history.replaceState(win.history.state, '', inDocument(win.location, inHash ? search + rest : rest + hash));
	return token || null;
}

/**
 * The page request while a share token is held: cms_shared first; its answer stands when it is the note
 * at this address, else (another note of a one-note share, not-found) cms_resolve answers.
 */
export function sharedRequest(config: Config, token: string, resolve: (path: string) => Promise<Answer> = (path) => rpc(config, 'cms_resolve', { ...vaultArg(config), p_path: path })) {
	return async (path: string): Promise<Answer> => {
		const answer = await rpc(config, 'cms_shared', { p_token: token, p_path: path });
		const body = answer.body as { kind?: unknown; entry?: { path?: unknown }; media?: unknown } | null;
		if (answer.status === 200 && body?.kind === 'entry' && body.entry?.path === path) {
			// cms_shared has no media list: a draft's files stay private (the storage policy has no token)
			return { status: 200, body: { media: [], ...body, shared: true } };
		}
		return resolve(path);
	};
}

/**
 * At boot, for an address with a share token or a sign-in's answer (src/app/init.ts, before the router reads
 * the address): both leave the address; a share token gives the page request that uses it.
 */
export function takeShare(win: Window, config: Config): { request: (path: string) => Promise<Answer> } | null {
	takeAuthReturn(win, config.supabaseUrl);
	const token = takeShareToken(win, config.router === 'hash');
	return token ? { request: sharedRequest(config, token) } : null;
}
