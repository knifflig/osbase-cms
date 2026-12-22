// The images of the warm-up (src/app/warm-up.ts): the pages it reads ahead are complete only when their
// images are in the browser's cache too, else opening one still lets its cover and cards pop in. This
// queue loads them in idle time, two at a time, at low priority, in tiers: lower tiers first, in the
// order they were added within a tier. Each image is signed through the app's one signer (the same key,
// so the same URL the view renders: src/media/signer.ts keeps a URL until shortly before it expires), then
// fetched and decoded with new Image(), which the view's <img> then finds complete. It stops at a cap
// (images or bytes per visit), with Save-Data or 2G, and when stopped. Nothing is stored: the browser's
// memory cache holds the images while this queue keeps their Image objects.
// Own code: nothing in the stack loads images ahead in idle time; new Image() + decode() is the web
// platform's way (an <link rel=prefetch> goes to the HTTP cache only and cannot be told the priority).

export type ImageJob = {
	/** the cms_media key: each file once per visit */
	key: string;
	/** 0 first */
	tier: number;
	/** the URL the view will render, null when the file cannot be loaded */
	url: () => Promise<string | null>;
	/** bytes to count when the browser does not say (a cross-origin response without Timing-Allow-Origin) */
	estimate: number;
};

export type Limits = { count: number; bytes: number };

type Options = {
	/** loads and decodes one image; resolves to its bytes (0 when unknown), null when it was in already */
	load: (url: string) => Promise<number | null>;
	idle: (fn: () => void) => void;
	/** a navigation is loading: wait */
	busy: () => boolean;
	/** the connection asks for no reads ahead: stop */
	slow: () => boolean;
	wait?: (ms: number) => Promise<void>;
	limits: Limits;
	concurrency?: number;
};

export type ImageWarmer = {
	add(jobs: readonly ImageJob[]): void;
	stop(): void;
	/** settles when the queue is empty and nothing is loading (or it stopped) */
	settled(): Promise<void>;
	/** what it has loaded: the count and the bytes */
	spent(): { count: number; bytes: number };
	/** false once stopped (a cap, the connection, stop()): add() takes nothing then */
	open(): boolean;
};

export function imageWarmer({ load, idle, busy, slow, wait = (ms) => new Promise((r) => setTimeout(r, ms)), limits, concurrency = 2 }: Options): ImageWarmer {
	const queue: ImageJob[] = [];
	const seen = new Set<string>();
	let stopped = false;
	let active = 0;
	let count = 0;
	let bytes = 0;
	let waiters: (() => void)[] = [];
	const whenIdle = () => new Promise<void>((resolve) => idle(resolve));
	const full = () => count >= limits.count || bytes >= limits.bytes;

	const settle = () => {
		if (active > 0 || (queue.length > 0 && !stopped)) return;
		const done = waiters;
		waiters = [];
		for (const w of done) w();
	};
	const stop = () => {
		stopped = true;
		queue.length = 0;
		settle();
	};

	/** the first job of the lowest tier */
	const take = (): ImageJob | undefined => {
		let best: ImageJob | undefined;
		for (const job of queue) if (!best || job.tier < best.tier) best = job;
		if (best) queue.splice(queue.indexOf(best), 1);
		return best;
	};

	const worker = async () => {
		active += 1;
		try {
			while (!stopped && queue.length) {
				await whenIdle();
				while (!stopped && busy()) await wait(250);
				if (stopped) return;
				if (slow() || full()) return stop();
				const job = take();
				if (!job) break;
				const url = await job.url().catch(() => null);
				if (!url || stopped) continue;
				const got = await load(url).catch(() => null);
				if (got === null) continue;
				count += 1;
				bytes += got > 0 ? got : job.estimate;
			}
		} finally {
			active -= 1;
			settle();
		}
	};

	return {
		add(jobs) {
			if (stopped) return;
			for (const job of jobs) {
				if (seen.has(job.key)) continue;
				seen.add(job.key);
				queue.push(job);
			}
			const start = Math.min(concurrency - active, queue.length);
			for (let i = 0; i < start; i++) void worker();
		},
		stop,
		settled: () =>
			new Promise<void>((resolve) => {
				waiters.push(resolve);
				settle();
			}),
		spent: () => ({ count, bytes }),
		open: () => !stopped,
	};
}

/** About a quarter of a byte per pixel (a photo as JPEG or WebP); 250 KB without a size. */
export const estimateBytes = (row: { width?: number | null; height?: number | null }) =>
	row.width && row.height ? Math.round(row.width * row.height * 0.25) : 250_000;

/**
 * Fetches and decodes one image at low priority, the way an <img> of the same URL in this document finds
 * it complete. Returns its bytes (0 when the browser does not say), or null when an image of this URL in
 * the document is complete already. Keeps the Image in `keep`, so the memory cache keeps the image.
 */
export async function loadImage(url: string, win: Window, keep: Set<HTMLImageElement>): Promise<number | null> {
	if (Array.from(win.document.querySelectorAll('img')).some((img) => img.complete && img.naturalWidth > 0 && img.currentSrc === url)) return null;
	const img = new (win as Window & typeof globalThis).Image();
	img.decoding = 'async';
	img.fetchPriority = 'low';
	img.src = url;
	await img.decode();
	keep.add(img);
	const entry = win.performance?.getEntriesByName?.(url).at(-1) as PerformanceResourceTiming | undefined;
	return entry ? entry.encodedBodySize || entry.transferSize || 0 : 0;
}
