/**
 * The log file: JSON Lines in the plugin's folder, `logs/<YYYY-MM-DD>-<device>.jsonl` (then `-2`,
 * `-3`… past MAX_BYTES). SupaBase Jump syncs the plugin folder with "Sync settings, themes and
 * plugins", and cms.process_file reads every line into cms.logs; a file per device and day means two
 * devices never write the same file, so Jump makes no conflict copies.
 *
 * Records are buffered and appended by `flush()` (every FLUSH_MS, and on unload), so Jump uploads a
 * file at most that often. `prune()` deletes the plugin's own log files older than the retention;
 * the rows in cms.logs stay.
 *
 * Own code: LogTape's file sinks (@logtape/file) use Node's fs, which mobile has not; the vault's
 * DataAdapter does the I/O here (src/adapters/logfiles.ts).
 */
import type { LogRecord, Sink } from '@logtape/logtape';
import { describe, LogWriteError } from '../../core/errors';
import { type FileRecord, toFileRecord } from '../record';

/** What the sink needs from the file system; the adapter is src/adapters/logfiles.ts. */
export interface LogIO {
	exists(path: string): Promise<boolean>;
	mkdir(path: string): Promise<void>;
	append(path: string, text: string): Promise<void>;
	size(path: string): Promise<number>;
	list(dir: string): Promise<string[]>;
	remove(path: string): Promise<void>;
}

export const FLUSH_MS = 10_000;
export const MAX_BYTES = 1_000_000;
/** Records kept while the file can't be written; older ones are dropped. */
const MAX_PENDING = 5_000;
const NAME_RE = /^(\d{4}-\d{2}-\d{2})-([a-z0-9]+)(?:-(\d+))?\.jsonl$/;

/** YYYY-MM-DD of a time, in UTC (as the record's ts). */
export function day(t: Date): string {
	return t.toISOString().slice(0, 10);
}

export class FileSink {
	private pending: FileRecord[] = [];
	private seq = 0;
	private part = 1;
	private partDay = '';
	private writing: Promise<void> | null = null;
	/** The last write error, for the settings page. */
	lastError: string | null = null;

	constructor(
		private io: LogIO,
		readonly dir: string,
		readonly device: string,
		readonly session: string,
		private onError: (e: LogWriteError) => void = () => {},
	) {}

	readonly sink: Sink = (r: LogRecord) => {
		this.seq++;
		if (this.pending.length >= MAX_PENDING) this.pending.shift();
		this.pending.push(toFileRecord(r, this.device, this.session, this.seq));
	};

	get pendingCount(): number {
		return this.pending.length;
	}

	/** The file records of `t`'s day go to now. */
	pathFor(t: Date, part = this.part): string {
		return `${this.dir}/${day(t)}-${this.device}${part > 1 ? `-${part}` : ''}.jsonl`;
	}

	/** Appends the buffered records. Never throws: a failure keeps them for the next flush and is reported once. */
	async flush(now = new Date()): Promise<void> {
		if (this.writing !== null) await this.writing;
		if (this.pending.length === 0) return;
		const records = this.pending;
		this.pending = [];
		this.writing = this.write(records, now).finally(() => (this.writing = null));
		await this.writing;
	}

	private async write(records: FileRecord[], now: Date): Promise<void> {
		const today = day(now);
		if (today !== this.partDay) {
			this.partDay = today;
			this.part = 1;
		}
		let path = this.pathFor(now);
		try {
			if (!(await this.io.exists(this.dir))) await this.io.mkdir(this.dir);
			while ((await this.io.exists(path)) && (await this.io.size(path)) >= MAX_BYTES) {
				this.part++;
				path = this.pathFor(now);
			}
			await this.io.append(path, records.map((r) => JSON.stringify(r)).join('\n') + '\n');
			this.lastError = null;
		} catch (e) {
			this.pending = [...records, ...this.pending].slice(-MAX_PENDING);
			const first = this.lastError === null;
			this.lastError = describe(e);
			if (first) this.onError(new LogWriteError(path, e));
		}
	}

	/** Deletes this plugin's log files (any device) whose day is more than `days` days before `now`. Returns the removed paths. */
	async prune(days: number, now = new Date()): Promise<string[]> {
		const cutoff = day(new Date(now.getTime() - days * 86_400_000));
		const removed: string[] = [];
		try {
			for (const path of await this.io.list(this.dir)) {
				const m = NAME_RE.exec(path.slice(path.lastIndexOf('/') + 1));
				if (m === null || m[1]! >= cutoff) continue;
				await this.io.remove(path);
				removed.push(path);
			}
		} catch (e) {
			this.onError(new LogWriteError(this.dir, e));
		}
		return removed;
	}
}
