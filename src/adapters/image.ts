/** The pixel size of an image attachment, decoded by the platform's image decoder. */
import type { App, TFile } from 'obsidian';
import { ImageDecodeError } from '../core/errors';

export interface ImageSize {
	width: number | null;
	height: number | null;
}

/** Fails with ImageDecodeError for formats the platform can't decode (e.g. HEIC on desktop). */
export async function imageSize(app: App, file: TFile): Promise<ImageSize> {
	try {
		const img = new Image();
		img.src = app.vault.getResourcePath(file);
		await img.decode();
		return { width: img.naturalWidth || null, height: img.naturalHeight || null };
	} catch (e) {
		throw new ImageDecodeError(file.path, e);
	}
}
