// What the boot script started (window.__cms); when it did not run (an index.html without it), the same
// is started now, from its own chunk: production pages always carry the boot script.
import type { Boot } from './start';

export async function getBoot(win: Window = window): Promise<Boot> {
	if (!win.__cms) {
		const { start } = await import('./launch');
		win.__cms = start(win);
	}
	return win.__cms;
}
