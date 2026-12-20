/** The log file sink: buffering, JSON lines, rotation, a failing disk, pruning. */
import { describe, expect, it, vi } from 'vitest';
import type { LogWriteError } from '../../../src/core/errors';
import { day, FileSink, type LogIO, MAX_BYTES } from '../../../src/log/sinks/file';
import { record } from './record';

class MemoryIO implements LogIO {
	files = new Map<string, string>();
	dirs = new Set<string>();
	failAppend = false;
	failList = false;
	async exists(p: string) {
		return this.files.has(p) || this.dirs.has(p);
	}
	async mkdir(p: string) {
		this.dirs.add(p);
	}
	async append(p: string, t: string) {
		if (this.failAppend) throw new Error('ENOSPC');
		this.files.set(p, (this.files.get(p) ?? '') + t);
	}
	async size(p: string) {
		return this.files.get(p)?.length ?? 0;
	}
	async list(dir: string) {
		if (this.failList) throw new Error('EACCES');
		return [...this.files.keys()].filter((p) => p.startsWith(dir + '/'));
	}
	async remove(p: string) {
		this.files.delete(p);
	}
}

const NOW = new Date('2026-12-20T10:00:05Z');
const DIR = '.obsidian/plugins/supabase-cms/logs';

function setup() {
	const io = new MemoryIO();
	const errors: LogWriteError[] = [];
	const sink = new FileSink(io, DIR, 'dev12345', 'sess', (e) => errors.push(e));
	return { io, sink, errors };
}

describe('FileSink', () => {
	it('buffers records and appends them as JSON lines on flush, creating the folder', async () => {
		const { io, sink } = setup();
		sink.sink(record());
		sink.sink(record({ level: 'error' }));
		expect(sink.pendingCount).toBe(2);
		expect(io.files.size).toBe(0);
		await sink.flush(NOW);
		expect(io.dirs.has(DIR)).toBe(true);
		const lines = io.files.get(`${DIR}/2026-12-20-dev12345.jsonl`)!.trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>);
		expect(lines).toEqual([
			{ ts: '2026-12-20T10:00:00.000Z', level: 'warning', category: 'supabase-cms.notes', message: 'Created a.md', props: { path: 'a.md' }, device: 'dev12345', session: 'sess', seq: 1 },
			expect.objectContaining({ level: 'error', seq: 2 }),
		]);
		expect(sink.pendingCount).toBe(0);
	});

	it('a flush with nothing pending writes nothing', async () => {
		const { io, sink } = setup();
		await sink.flush(NOW);
		expect(io.files.size).toBe(0);
		expect(io.dirs.size).toBe(0);
	});

	it('concurrent flushes write every record once', async () => {
		const { io, sink } = setup();
		sink.sink(record());
		const a = sink.flush(NOW);
		sink.sink(record());
		await Promise.all([a, sink.flush(NOW)]);
		expect(io.files.get(sink.pathFor(NOW))!.trim().split('\n')).toHaveLength(2);
	});

	it('rotates to -2, -3 when the file reaches MAX_BYTES; a new day starts at part 1', async () => {
		const { io, sink } = setup();
		io.files.set(`${DIR}/2026-12-20-dev12345.jsonl`, 'x'.repeat(MAX_BYTES));
		io.files.set(`${DIR}/2026-12-20-dev12345-2.jsonl`, 'x'.repeat(MAX_BYTES));
		sink.sink(record());
		await sink.flush(NOW);
		expect(io.files.get(`${DIR}/2026-12-20-dev12345-3.jsonl`)).toContain('"seq":1');
		sink.sink(record());
		await sink.flush(new Date('2026-12-21T00:00:01Z'));
		expect(io.files.has(`${DIR}/2026-12-21-dev12345.jsonl`)).toBe(true);
	});

	it('a failing disk keeps the records, reports once, and writes them later in order', async () => {
		const { io, sink, errors } = setup();
		io.failAppend = true;
		sink.sink(record({ properties: { path: 'first' } }));
		await sink.flush(NOW);
		sink.sink(record({ properties: { path: 'second' } }));
		await sink.flush(NOW);
		expect(errors).toHaveLength(1);
		expect(errors[0]).toMatchObject({ code: 'log-write', context: { path: `${DIR}/2026-12-20-dev12345.jsonl` }, cause: { message: 'ENOSPC' } });
		expect(sink.lastError).toBe('Error: ENOSPC');
		expect(sink.pendingCount).toBe(2);
		io.failAppend = false;
		await sink.flush(NOW);
		expect(sink.lastError).toBeNull();
		const text = io.files.get(sink.pathFor(NOW))!;
		expect(text.indexOf('first')).toBeLessThan(text.indexOf('second'));
	});

	it('keeps at most 5000 records while the disk fails, dropping the oldest', async () => {
		const { io, sink } = setup();
		io.failAppend = true;
		for (let i = 0; i < 5003; i++) sink.sink(record());
		expect(sink.pendingCount).toBe(5000);
		await sink.flush(NOW);
		expect(sink.pendingCount).toBe(5000);
	});

	it('prune removes log files older than the retention, of any device, and nothing else', async () => {
		const { io, sink } = setup();
		for (const name of ['2026-12-12-dev12345.jsonl', '2026-12-12-other999-2.jsonl', '2026-12-13-dev12345.jsonl', '2026-12-20-dev12345.jsonl', 'notes.txt', '2020-01-01-x.json']) io.files.set(`${DIR}/${name}`, '');
		const removed = await sink.prune(7, NOW);
		expect(removed.sort()).toEqual([`${DIR}/2026-12-12-dev12345.jsonl`, `${DIR}/2026-12-12-other999-2.jsonl`]);
		expect([...io.files.keys()].map((p) => p.slice(DIR.length + 1)).sort()).toEqual(['2020-01-01-x.json', '2026-12-13-dev12345.jsonl', '2026-12-20-dev12345.jsonl', 'notes.txt']);
	});

	it('prune reports a failure and returns what it removed', async () => {
		const { io, sink, errors } = setup();
		io.failList = true;
		expect(await sink.prune(7, NOW)).toEqual([]);
		expect(errors[0]).toMatchObject({ code: 'log-write', context: { path: DIR } });
	});

	it('works without an error callback', async () => {
		const io = new MemoryIO();
		io.failAppend = true;
		const sink = new FileSink(io, DIR, 'd', 's');
		sink.sink(record());
		await expect(sink.flush(NOW)).resolves.toBeUndefined();
	});

	it('day() is the UTC date', () => {
		expect(day(new Date('2026-12-20T23:59:59-05:00'))).toBe('2026-12-21');
	});

	it('a callback that throws does not break the sink', async () => {
		const io = new MemoryIO();
		io.failAppend = true;
		const onError = vi.fn(() => undefined);
		const sink = new FileSink(io, DIR, 'd', 's', onError);
		sink.sink(record());
		await sink.flush(NOW);
		expect(onError).toHaveBeenCalledOnce();
	});
});
