/**
 * The records for the Log tab (src/ui/views/log.ts): the last ones that passed the tab's level, kept
 * while the plugin runs, so the tab shows them when it opens and new ones as they come.
 * `unseen` counts warnings and worse that arrived since the tab was last looked at; a record an action
 * already showed as an alert (property `notified`, set by src/ui/action.ts) is listed but not counted.
 * Own code: LogTape has no in-memory sink with listeners (its stream and console sinks write text).
 */
import { compareLogLevel, type LogRecord, type Sink } from '@logtape/logtape';
import { type FileRecord, toFileRecord } from '../record';

export const BOOK_SIZE = 500;

export class LogBook {
	private records: FileRecord[] = [];
	private seq = 0;
	private listeners = new Set<() => void>();
	/** Warnings and worse since `seen()`. */
	unseen = 0;

	constructor(private max = BOOK_SIZE) {}

	readonly sink: Sink = (r: LogRecord) => {
		this.seq++;
		this.records.push(toFileRecord(r, '', '', this.seq));
		if (this.records.length > this.max) this.records.shift();
		if (r.properties['notified'] !== true && compareLogLevel(r.level, 'warning') >= 0) this.unseen++;
		this.changed();
	};

	/** Oldest first. */
	all(): readonly FileRecord[] {
		return this.records;
	}

	/** The user looked at the tab. */
	seen(): void {
		if (this.unseen === 0) return;
		this.unseen = 0;
		this.changed();
	}

	clear(): void {
		this.records = [];
		this.unseen = 0;
		this.changed();
	}

	/** Calls `fn` after every change; returns the function that stops it. */
	listen(fn: () => void): () => void {
		this.listeners.add(fn);
		return () => this.listeners.delete(fn);
	}

	private changed(): void {
		for (const fn of this.listeners) fn();
	}
}
