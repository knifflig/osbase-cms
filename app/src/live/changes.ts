// The change broadcasts (src/cms/contract.ts changePayload), gathered and acted on once things are quiet:
// every message within `delay` (1 s) of the last one goes into one batch, so a sync that touches many
// notes reloads each page once; `maxWait` keeps a steady stream from holding the batch back forever.
// Own code: a debounce over a few lines did not need a library.
import type { ChangePayload } from '@/cms/contract';

export type Batch = { all: true } | { all: false; paths: string[]; bases: string[] };

type Timers = { set: (fn: () => void, ms: number) => unknown; clear: (handle: unknown) => void; now: () => number };

const defaultTimers: Timers = {
	set: (fn, ms) => window.setTimeout(fn, ms),
	clear: (handle) => window.clearTimeout(handle as number),
	now: () => Date.now(),
};

export function createChangeQueue(apply: (batch: Batch) => void, { delay = 1000, maxWait = 5000, timers = defaultTimers } = {}) {
	let all = false;
	let paths = new Set<string>();
	let bases = new Set<string>();
	let timer: unknown = null;
	let first = 0;

	function flush() {
		timer = null;
		const batch: Batch = all ? { all: true } : { all: false, paths: [...paths], bases: [...bases] };
		all = false;
		paths = new Set();
		bases = new Set();
		apply(batch);
	}

	return {
		push(payload: ChangePayload): void {
			if ('all' in payload) all = true;
			else {
				for (const p of payload.paths) paths.add(p);
				for (const b of payload.bases ?? []) bases.add(b);
			}
			const now = timers.now();
			if (timer === null) first = now;
			else timers.clear(timer);
			timer = timers.set(flush, Math.max(0, Math.min(delay, first + maxWait - now)));
		},
		stop(): void {
			if (timer !== null) timers.clear(timer);
			timer = null;
		},
	};
}

const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

/**
 * The payload of a broadcast as the contract has it (changePayload, src/cms/contract.ts), checked by hand:
 * the contract's zod schema would stay in the first page's chunk if this chunk used it. Extra keys (the
 * `id` Realtime adds) pass.
 */
export function asChange(payload: unknown): ChangePayload | null {
	const p = payload as { all?: unknown; paths?: unknown; bases?: unknown } | null;
	if (p?.all === true) return { all: true };
	if (p && strings(p.paths) && (p.bases === undefined || strings(p.bases))) return { paths: p.paths, ...(p.bases && { bases: p.bases }) };
	return null;
}

/** Whether a batch touches the menus (an item's address changed, or everything): the shell reloads. */
export function touchesMenus(batch: Batch, menuPaths: readonly (string | null)[]): boolean {
	return batch.all || batch.paths.some((p) => menuPaths.includes(p));
}
