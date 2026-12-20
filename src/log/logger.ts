/**
 * Loggers of the plugin: one LogTape category per area, below `supabase-cms`.
 *
 * Component: LogTape (@logtape/logtape 2.4.3): structured records, hierarchical categories, sinks and
 * filters, no dependencies, runs on desktop and mobile. Checked and not used: Consola (Node-oriented
 * reporters, no category tree), console.* directly (no levels per target, no file).
 *
 * Message templates use LogTape's `{name}` placeholders, filled from the properties, so every value
 * also stays a structured property in the file and in cms.logs.
 */
import { getLogger, type Logger } from '@logtape/logtape';
import type { LogArea } from '../core/settings/types';

export const ROOT = 'supabase-cms';

export function logger(area: LogArea): Logger {
	return getLogger([ROOT, area]);
}
