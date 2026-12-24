import { describe, expect, it } from 'vitest';
import { createTranslator } from 'use-intl';
import { loadMessages } from './messages';

type T = (key: string, values?: Record<string, string | number>) => string;
const translator = async (locale: string, lang = locale) => createTranslator({ locale, messages: await loadMessages(lang) }) as unknown as T;

describe('messages', () => {
	it('format every language over the English base, precompiled messages with arguments included', async () => {
		const de = await translator('de');
		expect(de('Placeholder.kind', { kind: 'entry' })).toBe('Ansicht: entry');
		expect(de('Entry.minutes', { minutes: 2 })).toBe('2 Minuten');
		const en = await translator('en');
		expect(en('Entry.minutes', { minutes: 1 })).toBe('1 minute');
	});
	it('fall back to English for a language without a file or a key', async () => {
		const fr = await translator('fr', 'fr-CA');
		expect(fr('NotFound.title')).toBe('Page not found');
	});
});
