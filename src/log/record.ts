/**
 * A log record as it is written to the log file (one JSON object per line) and read by cms.process_file
 * into cms.logs. Keep the field names in step with the setup SQL (supabase/versions) (`cms.ingest_log`).
 */
import type { LogRecord } from '@logtape/logtape';
import { CmsError } from '../core/errors';

export interface FileRecord {
	/** ISO 8601, UTC. */
	ts: string;
	level: string;
	/** Dotted, e.g. osbase-cms.notes. */
	category: string;
	message: string;
	props: Record<string, unknown>;
	/** The device that wrote it (src/adapters/logfiles.ts, deviceId). */
	device: string;
	/** One per plugin start. */
	session: string;
	/** Counts the records of a session from 1: (device, session, seq) is unique. */
	seq: number;
}

/** Keys whose values never leave the plugin. */
/** Words of a property name that mark a secret; a name is split at camelCase, `_`, `-` and `.`, so
 * `apiKey` and `auth_header` are secrets but `authors` and `monkey` are not. */
const SECRET_WORDS = new Set(['key', 'token', 'secret', 'password', 'passwd', 'email', 'auth', 'authorization', 'cookie']);
const SECRET = { test: (name: string): boolean => name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[_\-.\s]+/).some((w) => SECRET_WORDS.has(w.toLowerCase())) };

/**
 * The message with its placeholders filled in from the redacted properties, so a secret named in a
 * placeholder ({apiKey}) never reaches the text. A tagged-template message has no names: its values
 * are filled in as LogTape rendered them.
 */
export function renderMessage(r: Pick<LogRecord, 'message' | 'rawMessage' | 'properties'>): string {
	if (typeof r.rawMessage === 'string') {
		const props = redact(r.properties);
		return r.rawMessage.replace(/\{(\w+)\}/g, (all, key: string) => (key in props ? text(props[key]) : all));
	}
	return r.message.map((part, i) => (i % 2 === 0 ? String(part) : text(part))).join('');
}

function text(v: unknown): string {
	return typeof v === 'string' ? v : safeJson(v);
}

function safeJson(v: unknown): string {
	try {
		return JSON.stringify(plain(v, 0)) ?? String(v);
	} catch {
		// a value JSON can't hold: its type is all there is to say
		return typeof v;
	}
}

/** An error as plain data: name, message, code, context, stack and its cause. */
export function errorData(e: unknown, depth = 0): Record<string, unknown> {
	if (!(e instanceof Error)) return { value: String(e) };
	const data: Record<string, unknown> = { name: e.name, message: e.message };
	if (e instanceof CmsError) {
		data['code'] = e.code;
		data['context'] = e.context;
	}
	if (e.stack !== undefined) data['stack'] = e.stack;
	const cause = (e as { cause?: unknown }).cause;
	if (cause !== undefined && depth < 3) data['cause'] = errorData(cause, depth + 1);
	return data;
}

/** A value as JSON-safe data, secrets redacted, depth and size capped. */
export function plain(v: unknown, depth: number): unknown {
	if (v === null || typeof v === 'boolean' || typeof v === 'number' || typeof v === 'string') return typeof v === 'string' && v.length > 2000 ? `${v.slice(0, 2000)}…` : v;
	if (v === undefined) return null;
	if (v instanceof Error) return errorData(v);
	if (depth > 4) return '[…]';
	if (Array.isArray(v)) return v.slice(0, 50).map((x) => plain(x, depth + 1));
	if (typeof v === 'object') {
		const out: Record<string, unknown> = {};
		for (const [k, x] of Object.entries(v as Record<string, unknown>)) out[k] = SECRET.test(k) ? '[redacted]' : plain(x, depth + 1);
		return out;
	}
	return typeof v === 'bigint' ? v.toString() : `[${typeof v}]`;
}

/** Properties without secrets, as JSON-safe data. */
export function redact(props: Record<string, unknown>): Record<string, unknown> {
	return plain(props, 0) as Record<string, unknown>;
}

export function toFileRecord(r: LogRecord, device: string, session: string, seq: number): FileRecord {
	return {
		ts: new Date(r.timestamp).toISOString(),
		level: r.level,
		category: r.category.join('.'),
		message: renderMessage(r),
		props: redact(r.properties),
		device,
		session,
		seq,
	};
}
