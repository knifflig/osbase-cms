/** A LogTape record for tests. */
import type { LogRecord } from '@logtape/logtape';

export function record(over: Partial<LogRecord> = {}): LogRecord {
	return {
		category: ['supabase-cms', 'notes'],
		level: 'warning',
		message: ['Created ', 'a.md', ''],
		rawMessage: 'Created {path}',
		timestamp: Date.parse('2026-12-20T10:00:00Z'),
		properties: { path: 'a.md' },
		...over,
	};
}
