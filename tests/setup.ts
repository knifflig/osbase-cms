/**
 * Globals the plugin finds in Obsidian's window: window timers, the image decoder and constructed stylesheets.
 * Reset before every integration test, with the mock's UI records and LogTape's configuration.
 */
import { resetSync } from '@logtape/logtape';
import { afterEach, beforeEach } from 'vitest';
import { createRequire } from 'node:module';
import { createFragment, Modal, Notice, Platform, requested, responses, gates } from './mocks/obsidian';

/** Image sizes by resource path; a path missing here fails to decode. */
export const images = new Map<string, [number, number]>();

class FakeImage {
	src = '';
	naturalWidth = 0;
	naturalHeight = 0;
	async decode(): Promise<void> {
		const size = images.get(this.src);
		if (size === undefined) throw new Error('EncodingError: The source image cannot be decoded.');
		[this.naturalWidth, this.naturalHeight] = size;
	}
}

/** A constructed stylesheet (the status pages' shadow root, src/ui/views/status-shadow.ts): keeps its text. */
export class FakeStyleSheet {
	/** How many were made (tests check that redraws make none). */
	static made = 0;
	text = '';
	constructor() {
		FakeStyleSheet.made++;
	}
	replaceSync(text: string): void {
		this.text = text;
	}
}

/** URLs the plugin opened with window.open (Obsidian's plugin pages), and the target of each. */
export const opened: string[] = [];
export const openTargets: Array<string | undefined> = [];

/** The window's events (the website preview listens for the frame's messages on it). */
const windowEvents = new EventTarget();

Object.assign(globalThis, {
	window: globalThis,
	addEventListener: windowEvents.addEventListener.bind(windowEvents),
	removeEventListener: windowEvents.removeEventListener.bind(windowEvents),
	dispatchEvent: windowEvents.dispatchEvent.bind(windowEvents),
	// Obsidian's desktop renderer has Node's require (src/adapters/website-server.ts loads http with it)
	require: createRequire(import.meta.url),
	Image: FakeImage,
	CSSStyleSheet: FakeStyleSheet,
	createFragment,
	open: (url: string, target?: string) => {
		opened.push(url);
		openTargets.push(target);
		return null;
	},
});

beforeEach(() => {
	Notice.shown = [];
	Platform.isMobile = false;
	Platform.isDesktop = true;
	Platform.isDesktopApp = true;
	responses.clear();
	gates.clear();
	requested.length = 0;
	Modal.opened = [];
	images.clear();
	opened.length = 0;
	openTargets.length = 0;
});

afterEach(() => {
	resetSync();
});
