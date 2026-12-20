/** The system clipboard (navigator.clipboard, available on desktop and mobile). */
import { ClipboardError } from '../core/errors';

export async function copyText(text: string, what: string): Promise<void> {
	try {
		await navigator.clipboard.writeText(text);
	} catch (e) {
		throw new ClipboardError(what, e);
	}
}
