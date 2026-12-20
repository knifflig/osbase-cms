/** Property values: which values fit a collection property's type (same rules as cms.value_fits). */
import type { ValueType } from '../settings/types';

/** A number written as text, as cms.is_number accepts it: decimal notation only. */
export const NUMBER_RE = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d{1,3})?$/;

/** Is `value` valid for a collection property of `type`? Values come from Obsidian's frontmatter. */
export function valueFits(type: ValueType, value: unknown): boolean {
	if (value === null || value === undefined || value === '') return true;
	switch (type) {
		case 'text':
			return typeof value === 'string' || typeof value === 'number';
		case 'multitext':
			return Array.isArray(value) ? value.every((v) => typeof v === 'string' || typeof v === 'number') : typeof value === 'string';
		case 'number':
			return (typeof value === 'number' && Number.isFinite(value)) || (typeof value === 'string' && NUMBER_RE.test(value.trim()));
		case 'checkbox':
			return typeof value === 'boolean' || value === 'true' || value === 'false';
		case 'date':
			return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
		case 'datetime':
			return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?)?$/.test(value.trim());
	}
}
