// The website's strings (src/messages/<lang>.json, copied from the starter's messages/ and extended).
// Every language loads as its own small chunk; English is the base, so a language may leave keys out.
import { use } from 'react';
import type { AbstractIntlMessages } from 'use-intl';

const files = import.meta.glob<{ default: AbstractIntlMessages }>('../messages/*.json');
export const FALLBACK = 'en';

/** The languages with a messages file. */
export const messageLanguages = Object.keys(files).map((f) => f.replace(/^.*\/(.+)\.json$/, '$1'));

function merge(base: AbstractIntlMessages, over: AbstractIntlMessages): AbstractIntlMessages {
	const out: AbstractIntlMessages = { ...base };
	for (const [key, value] of Object.entries(over)) {
		const below = out[key];
		// a precompiled message is an array: only groups of messages (plain objects) merge
		const group = (v: unknown): v is AbstractIntlMessages => typeof v === 'object' && v !== null && !Array.isArray(v);
		out[key] = group(value) && group(below) ? merge(below, value) : value;
	}
	return out;
}

const loaded = new Map<string, Promise<AbstractIntlMessages>>();
const ready = new Map<string, AbstractIntlMessages>();
const keyOf = (lang: string) => lang.split('-')[0] ?? FALLBACK;

/** The messages of a language over the English ones; English alone for a language without a file. */
export function loadMessages(lang: string): Promise<AbstractIntlMessages> {
	const key = keyOf(lang);
	let messages = loaded.get(key);
	if (!messages) {
		const load = (l: string) => files[`../messages/${l}.json`]?.().then((m) => m.default) ?? Promise.resolve({});
		messages = Promise.all([load(FALLBACK), key === FALLBACK ? Promise.resolve({}) : load(key)]).then(([base, own]) => {
			const merged = merge(base, own);
			ready.set(key, merged);
			return merged;
		});
		loaded.set(key, messages);
	}
	return messages;
}

/** The messages of a language for a component: at once when loaded, else it suspends until they are. */
export function useMessages(lang: string): AbstractIntlMessages {
	return ready.get(keyOf(lang)) ?? use(loadMessages(lang));
}
