/** Names derived from the settings: the main language, a language's own name, a listing's title. */
import type { CmsSettings, ListName } from './types';

export const DEFAULT_LANGUAGE = 'en';

/** The main language: the first of the list. */
export function mainLanguage(s: CmsSettings): string {
	return s.site.languages[0]?.code ?? DEFAULT_LANGUAGE;
}

/** The name a language has in itself (de → Deutsch), from Intl.DisplayNames; '' if unknown. */
export function languageName(code: string): string {
	try {
		const n = new Intl.DisplayNames([code], { type: 'language' }).of(code) ?? '';
		return n === code ? '' : n.charAt(0).toLocaleUpperCase(code) + n.slice(1);
	} catch {
		// Intl rejects codes that are no BCP 47 tag (e.g. "x"): no name, the code is shown instead
		return '';
	}
}

/** The title of a listing in a language: its own, else the main language's, else the list's name. */
export function listTitle(s: CmsSettings, item: { name: string; names: Record<string, ListName> }, lang: string): string {
	return item.names[lang]?.title || item.names[mainLanguage(s)]?.title || item.name;
}
