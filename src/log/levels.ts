/**
 * Which records reach which target. Debug off: DEBUG_OFF_LEVELS (warnings and errors to the file and
 * the Log tab, nothing to the console). Debug on: the level chosen per target; an area with a
 * level of its own uses that level for every target that is not off.
 */
import { compareLogLevel, type LogRecord } from '@logtape/logtape';
import { DEBUG_OFF_LEVELS } from '../core/settings/defaults';
import { LOG_AREAS, type LogArea, type LoggingSettings, type LogLevel, type LogTarget, type TargetLevel } from '../core/settings/types';
import { ROOT } from './logger';

/** The lowest level that reaches `target` for records of `area` (null: the area is not one of ours). */
export function lowestLevel(s: LoggingSettings, target: LogTarget, area: LogArea | null): TargetLevel {
	const base = s.debug ? s.levels[target] : DEBUG_OFF_LEVELS[target];
	if (!s.debug || base === 'off' || area === null) return base;
	return s.areas[area] ?? base;
}

/** The area of a record's category, e.g. ['supabase-cms', 'notes'] → notes. */
export function areaOf(category: readonly string[]): LogArea | null {
	const a = category[0] === ROOT ? category[1] : undefined;
	return a !== undefined && (LOG_AREAS as readonly string[]).includes(a) ? (a as LogArea) : null;
}

export function passes(level: LogLevel, lowest: TargetLevel): boolean {
	return lowest !== 'off' && compareLogLevel(level, lowest) >= 0;
}

/** A filter for one target. */
export function targetFilter(s: LoggingSettings, target: LogTarget): (r: LogRecord) => boolean {
	return (r) => passes(r.level, lowestLevel(s, target, areaOf(r.category)));
}
