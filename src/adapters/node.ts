/**
 * Node's modules in Obsidian's desktop app. They exist only there, so they are loaded with
 * `window.require` behind `Platform.isDesktopApp` (the plugin is not desktop-only); tsconfig has no
 * Node types, so each caller types the few calls it makes. Elsewhere (mobile) they throw
 * WebsiteSetupError('node-only'); the mobile preview uses Capacitor instead (./website-host.ts).
 */
import { Platform } from 'obsidian';
import { WebsiteSetupError } from '../core/errors';

export function nodeModule<T>(id: string): T {
	const req = (window as unknown as { require?: (id: string) => unknown }).require;
	if (!Platform.isDesktopApp || typeof req !== 'function') throw new WebsiteSetupError('node-only', id);
	return req(id) as T;
}
