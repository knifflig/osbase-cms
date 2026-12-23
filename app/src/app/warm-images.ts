// The images of the warm-up (src/app/warm-up.ts): the pages it reads ahead are complete only when their
// images are in the browser's cache too, else opening one still lets its cover and cards pop in. This
// queue loads them in idle time, two at a time, at low priority, in tiers: lower tiers first, in the
// order they were added within a tier. Each image is signed through the app's one signer (the same key,
// so the same URL the view renders: src/media/signer.ts keeps a URL until shortly before it expires; a URL
// with less than a minute left is never loaded), then fetched with new Image() and let go once it has
// loaded: the view's <img> of the same URL then comes from the HTTP cache (Storage answers a signed URL
// with Expires at the signature's end, and ETag and Last-Modified). It pauses while a navigation loads
// and while the tab is hidden, and stops at its caps (images, the main one, and estimated bytes, both
// per visit, each slot reserved before a load starts), with Save-Data or 2G, and when stopped.
// Own code: nothing in the stack loads images ahead in idle time; new Image() is the web platform's way
// that takes a priority (<link rel=prefetch> cannot be told one).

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
	/** loads one image; resolves to its bytes (0 when unknown), null when it was in already */
	load: (url: string) => Promise<number | null>;
	idle: (fn: () => void) => void;
	/** a navigation is loading, or the tab is hidden: wait */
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
	/** forgets which files it has loaded (their URLs changed: a new reader), so they are taken again */
	reset(): void;
};

export function imageWarmer({ load, idle, busy, slow, wait = (ms) => new Promise((r) => setTimeout(r, ms)), limits, concurrency = 2 }: Options): ImageWarmer {
	const queue: ImageJob[] = [];
	const seen = new Set<string>();
	let stopped = false;
	let active = 0;
	let count = 0;
	let bytes = 0;
	// loads under way: their slots and estimated bytes are taken before they start
	let reservedCount = 0;
	let reservedBytes = 0;
	let waiters: (() => void)[] = [];
	const whenIdle = () => new Promise<void>((resolve) => idle(resolve));
	// whether `next` would go past a cap, counting the loads under way
	const full = (next: ImageJob) => count + reservedCount + 1 > limits.count || bytes + reservedBytes + next.estimate > limits.bytes;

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
	const first = (): ImageJob | undefined => {
		let best: ImageJob | undefined;
		for (const job of queue) if (!best || job.tier < best.tier) best = job;
		return best;
	};

	const worker = async () => {
		active += 1;
		try {
			while (!stopped && queue.length) {
				await whenIdle();
				while (!stopped && busy()) await wait(250);
				if (stopped) return;
				if (slow()) return stop();
				const job = first();
				if (!job) break;
				if (full(job)) {
					// a load under way may still fail and free its slot; then nothing more
					if (reservedCount === 0) return stop();
					await wait(250);
					continue;
				}
				queue.splice(queue.indexOf(job), 1);
				reservedCount += 1;
				reservedBytes += job.estimate;
				let got: number | null = null;
				try {
					const url = await job.url().catch(() => null);
					if (url && !stopped) got = await load(url).catch(() => null);
				} finally {
					reservedCount -= 1;
					reservedBytes -= job.estimate;
				}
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
		reset: () => seen.clear(),
	};
}

/** A byte per pixel, on the safe side (a photo as JPEG is about a quarter of that); 500 KB without a size. */
export const estimateBytes = (row: { width?: number | null; height?: number | null }) => (row.width && row.height ? Math.round(row.width * row.height) : 500_000);

/**
 * Fetches one image at low priority into the HTTP cache, where the view's <img> of the same URL finds it;
 * the Image is let go once it has loaded or failed (no decode: the decoded pixels would stay in memory).
 * Resolves to its bytes (0 when the browser does not say: a cross-origin answer without
 * Timing-Allow-Origin), null when an image of this URL in the document is complete already. Rejects when
 * it cannot load.
 */
export function loadImage(url: string, win: Window): Promise<number | null> {
	if (Array.from(win.document.querySelectorAll('img')).some((img) => img.complete && img.naturalWidth > 0 && img.currentSrc === url)) return Promise.resolve(null);
	return new Promise((resolve, reject) => {
		let img: HTMLImageElement | null = new (win as Window & typeof globalThis).Image();
		const done = (ok: boolean) => {
			if (img) img.onload = img.onerror = null;
			img = null;
			if (!ok) return reject(new Error('image did not load'));
			const entry = win.performance?.getEntriesByName?.(url).at(-1) as PerformanceResourceTiming | undefined;
			resolve(entry ? entry.encodedBodySize || entry.transferSize || 0 : 0);
		};
		img.onload = () => done(true);
		img.onerror = () => done(false);
		img.fetchPriority = 'low';
		img.src = url;
	});
}
