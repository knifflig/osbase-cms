/**
 * Globals the plugin finds in Obsidian's window: window timers, the clipboard and the image decoder.
 * Reset before every integration test, with the mock's UI records and LogTape's configuration.
 */
import { resetSync } from '@logtape/logtape';
import { afterEach, beforeEach } from 'vitest';
import { createFragment, Modal, Notice, Platform } from './mocks/obsidian';

export const clipboard = { text: '', fail: false };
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

/** URLs the plugin opened with window.open (Obsidian's plugin pages). */
export const opened: string[] = [];

Object.assign(globalThis, {
	window: globalThis,
	Image: FakeImage,
	createFragment,
	open: (url: string) => {
		opened.push(url);
		return null;
	},
});
Object.defineProperty(globalThis, 'navigator', {
	configurable: true,
	value: {
		clipboard: {
			writeText: async (t: string) => {
				if (clipboard.fail) throw new Error('NotAllowedError: Document is not focused.');
				clipboard.text = t;
			},
		},
	},
});

beforeEach(() => {
	Notice.shown = [];
	Platform.isMobile = false;
	Platform.isDesktop = true;
	Modal.opened = [];
	clipboard.text = '';
	clipboard.fail = false;
	images.clear();
	opened.length = 0;
});

afterEach(() => {
	resetSync();
});
