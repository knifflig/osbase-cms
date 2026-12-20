/** The last records in memory, for the debug report. */
import type { LogRecord, Sink } from '@logtape/logtape';
import { type FileRecord, toFileRecord } from '../record';

export class MemorySink {
	private records: FileRecord[] = [];
	private seq = 0;

	constructor(private max = 500) {}

	readonly sink: Sink = (r: LogRecord) => {
		this.seq++;
		this.records.push(toFileRecord(r, '', '', this.seq));
		if (this.records.length > this.max) this.records.shift();
	};

	recent(): readonly FileRecord[] {
		return this.records;
	}
}
