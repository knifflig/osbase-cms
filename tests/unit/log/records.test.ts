/** Records as written: message rendering, redaction, error data; levels; the Log tab's book and the memory sink. */
import { describe, expect, it } from 'vitest';
import { FolderError, UnexpectedError } from '../../../src/core/errors';
import { DEFAULT_LOGGING } from '../../../src/core/settings/defaults';
import type { LoggingSettings } from '../../../src/core/settings/types';
import { areaOf, lowestLevel, passes, targetFilter } from '../../../src/log/levels';
import { errorData, plain, redact, renderMessage, toFileRecord } from '../../../src/log/record';
import { MemorySink } from '../../../src/log/sinks/memory';
import { BOOK_SIZE, LogBook } from '../../../src/log/sinks/view';
import { record } from './record';

describe('renderMessage', () => {
	it('fills placeholders from the redacted properties', () => {
		expect(renderMessage(record({ rawMessage: 'Key {apiKey} for {path} ({n}) {missing}', properties: { apiKey: 'sk-1', path: 'a.md', n: { x: 1 } } }))).toBe('Key [redacted] for a.md ({"x":1}) {missing}');
	});

	it('a tagged template: the values as LogTape rendered them', () => {
		expect(renderMessage({ message: ['Moved ', 'a', ' to ', { to: 'b' }, ''], rawMessage: Object.assign(['Moved ', ' to ', ''], { raw: ['Moved ', ' to ', ''] }), properties: {} })).toBe('Moved a to {"to":"b"}');
	});
});

describe('plain and redact', () => {
	it('redacts names with a secret word, not names that only contain one', () => {
		expect(redact({ authors: ['[[Ana]]'], author: 'Ana', monkey: 1, keyboard: 2, apiKey: 'k', auth_header: 'h', 'session-token': 't', Authorization: 'a', userEmail: 'e' })).toEqual({ authors: ['[[Ana]]'], author: 'Ana', monkey: 1, keyboard: 2, apiKey: '[redacted]', auth_header: '[redacted]', 'session-token': '[redacted]', Authorization: '[redacted]', userEmail: '[redacted]' });
	});

	it('redacts secret keys at every depth', () => {
		expect(redact({ token: 't', user: { email: 'e', name: 'n' }, list: [{ password: 'p' }], authHeader: 'x' })).toEqual({ token: '[redacted]', user: { email: '[redacted]', name: 'n' }, list: [{ password: '[redacted]' }], authHeader: '[redacted]' });
	});

	it('caps strings, arrays and depth; maps exotic values', () => {
		expect(plain('x'.repeat(2001), 0)).toBe(`${'x'.repeat(2000)}…`);
		expect(plain(Array.from({ length: 60 }, (_, i) => i), 0)).toHaveLength(50);
		expect(plain({ a: { b: { c: { d: { e: { f: 1 } } } } } }, 0)).toEqual({ a: { b: { c: { d: { e: '[…]' } } } } });
		expect(plain(undefined, 0)).toBeNull();
		expect(plain(10n, 0)).toBe('10');
		expect(plain(() => 1, 0)).toBe('[function]');
		expect(plain(Symbol('s'), 0)).toBe('[symbol]');
		expect(plain(true, 0)).toBe(true);
	});

	it('errors become error data', () => {
		expect(plain(new Error('x'), 0)).toMatchObject({ name: 'Error', message: 'x' });
	});
});

describe('errorData', () => {
	it('CmsError: code, context and the cause chain up to three levels', () => {
		let cause: unknown = 'root';
		for (let i = 0; i < 5; i++) cause = Object.assign(new Error(`level ${i}`), { cause });
		const data = errorData(new FolderError('move', 'a', 'b', cause));
		expect(data).toMatchObject({ name: 'FolderError', code: 'folder-move', context: { path: 'a', to: 'b' }, cause: { message: 'level 4', cause: { message: 'level 3', cause: { message: 'level 2' } } } });
		expect(((data['cause'] as Record<string, Record<string, Record<string, unknown>>>)['cause']!['cause']!)['cause']).toBeUndefined();
	});

	it('a thrown non-error', () => {
		expect(errorData('text')).toEqual({ value: 'text' });
	});

	it('an error without a stack', () => {
		const e = new Error('s');
		delete e.stack;
		expect(errorData(e)).toEqual({ name: 'Error', message: 's' });
	});
});

describe('toFileRecord', () => {
	it('dots the category and redacts the properties', () => {
		expect(toFileRecord(record({ properties: { path: 'a.md', secret: 1 } }), 'd', 's', 3)).toMatchObject({ category: 'supabase-cms.notes', props: { path: 'a.md', secret: '[redacted]' }, seq: 3 });
	});

	it('a value JSON can not hold is named by its type', () => {
		const cyclic: Record<string, unknown> = {};
		cyclic['self'] = cyclic;
		expect(renderMessage(record({ rawMessage: '{v}', properties: { v: cyclic } }))).toBe('{"self":{"self":{"self":{"self":"[…]"}}}}');
		expect(renderMessage({ message: ['', 1n, ''], rawMessage: Object.assign(['', ''], { raw: ['', ''] }), properties: {} })).toBe('"1"');
	});
});

describe('levels', () => {
	const on = (over: Partial<LoggingSettings> = {}): LoggingSettings => ({ ...DEFAULT_LOGGING, debug: true, ...over });

	it('debug off: warnings to the file and the Log tab, nothing to the console, areas ignored', () => {
		const s = { ...DEFAULT_LOGGING, areas: { notes: 'trace' as const } };
		expect(lowestLevel(s, 'file', 'notes')).toBe('warning');
		expect(lowestLevel(s, 'view', 'notes')).toBe('warning');
		expect(lowestLevel(s, 'console', 'notes')).toBe('off');
	});

	it('debug on: the target levels; an area level for targets that are not off', () => {
		const s = on({ levels: { file: 'info', view: 'off', console: 'debug' }, areas: { check: 'trace' } });
		expect(lowestLevel(s, 'file', 'notes')).toBe('info');
		expect(lowestLevel(s, 'file', 'check')).toBe('trace');
		expect(lowestLevel(s, 'view', 'check')).toBe('off');
		expect(lowestLevel(s, 'console', null)).toBe('debug');
	});

	it('areaOf', () => {
		expect(areaOf(['supabase-cms', 'vault'])).toBe('vault');
		expect(areaOf(['supabase-cms', 'nope'])).toBeNull();
		expect(areaOf(['supabase-cms'])).toBeNull();
		expect(areaOf(['other', 'vault'])).toBeNull();
	});

	it('passes and targetFilter', () => {
		expect(passes('error', 'warning')).toBe(true);
		expect(passes('info', 'warning')).toBe(false);
		expect(passes('fatal', 'off')).toBe(false);
		const f = targetFilter(on({ areas: { notes: 'error' } }), 'file');
		expect(f(record({ level: 'warning' }))).toBe(false);
		expect(f(record({ level: 'warning', category: ['supabase-cms', 'vault'] }))).toBe(true);
	});
});

describe('LogBook', () => {
	it('keeps the last records and tells its listeners', () => {
		const book = new LogBook(2);
		let calls = 0;
		const stop = book.listen(() => calls++);
		for (const path of ['a', 'b', 'c']) book.sink(record({ properties: { path } }));
		expect(book.all().map((r) => r.props['path'])).toEqual(['b', 'c']);
		expect(calls).toBe(3);
		stop();
		book.sink(record());
		expect(calls).toBe(3);
	});

	it('counts unseen warnings and worse, not records an alert already showed', () => {
		const book = new LogBook();
		book.sink(record({ level: 'info' }));
		book.sink(record({ level: 'warning' }));
		book.sink(record({ level: 'fatal' }));
		book.sink(record({ level: 'error', properties: { notified: true } }));
		expect(book.unseen).toBe(2);
		expect(book.all()).toHaveLength(4);
		let calls = 0;
		book.listen(() => calls++);
		book.seen();
		book.seen();
		expect([book.unseen, calls]).toEqual([0, 1]);
	});

	it('clear empties it; it holds BOOK_SIZE by default', () => {
		const book = new LogBook();
		for (let i = 0; i <= BOOK_SIZE; i++) book.sink(record({ level: 'warning' }));
		expect(book.all()).toHaveLength(BOOK_SIZE);
		book.clear();
		expect([book.all().length, book.unseen]).toEqual([0, 0]);
	});
});

describe('MemorySink', () => {
	it('keeps the last records', () => {
		const m = new MemorySink(2);
		for (const path of ['a', 'b', 'c']) m.sink(record({ properties: { path } }));
		expect(m.recent().map((r) => r.props['path'])).toEqual(['b', 'c']);
		expect(m.recent().map((r) => r.seq)).toEqual([2, 3]);
	});

	it('holds 500 by default', () => {
		const m = new MemorySink();
		for (let i = 0; i < 501; i++) m.sink(record());
		expect(m.recent()).toHaveLength(500);
	});
});

describe('UnexpectedError message', () => {
	it('describes what was thrown', () => {
		expect(new UnexpectedError('X', new TypeError('t')).message).toBe('X failed: TypeError: t');
		expect(new UnexpectedError('X', 's').message).toBe('X failed: s');
		expect(new UnexpectedError('X', { a: 1 }).message).toBe('X failed: {"a":1}');
		expect(new UnexpectedError('X', undefined).message).toBe('X failed: undefined');
		const cyclic: Record<string, unknown> = {};
		cyclic['self'] = cyclic;
		expect(new UnexpectedError('X', cyclic).message).toBe('X failed: object');
	});
});
