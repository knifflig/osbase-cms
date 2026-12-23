/**
 * Writing to the clipboard, for the one copy button of the settings (Publishing → Address on this
 * computer, a short text the user asked to copy). Everything else to copy is shown in a box
 * (src/ui/modals/copy.ts); the plugin never reads the clipboard. Obsidian has no clipboard API of its
 * own (checked 1.13–1.15 typings), so this is the web's navigator.clipboard, which Obsidian's desktop
 * and mobile apps both have.
 */
import { ClipboardError } from '../core/errors';

/** Copies `text`; `what` names it in the error. Throws ClipboardError. */
export async function writeClipboard(text: string, what: string): Promise<void> {
	try {
		await navigator.clipboard.writeText(text);
	} catch (e) {
		throw new ClipboardError(what, e);
	}
}
