import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION, SETUP_SQL } from '../../../src/core/sql/bundle';

const dir = new URL('../../../supabase/versions/', import.meta.url);
const versions = readdirSync(dir)
	.map((f) => /^cms\.v(\d+)\.sql$/.exec(f)?.[1])
	.filter((v): v is string => v !== undefined)
	.map(Number)
	.sort((a, b) => a - b);

describe('versioned setup SQL', () => {
	it('bundles the highest version in supabase/versions', () => {
		expect(SCHEMA_VERSION).toBe(versions.at(-1));
		expect(SETUP_SQL).toBe(readFileSync(new URL(`cms.v${SCHEMA_VERSION}.sql`, dir), 'utf8'));
	});

	it('records its own version in cms.meta and in its header', () => {
		expect(SETUP_SQL).toContain(`(schema version ${SCHEMA_VERSION})`);
		expect(SETUP_SQL).toContain(`'schema_version', '${SCHEMA_VERSION}'`);
	});

	it('keeps every released version unchanged (supabase/versions/SHA256SUMS)', () => {
		const sums = readFileSync(new URL('SHA256SUMS', dir), 'utf8').trim().split('\n');
		expect(sums.length).toBeGreaterThan(0);
		for (const line of sums) {
			const [sum, file] = line.split(/\s+/);
			const actual = createHash('sha256').update(readFileSync(new URL(file!, dir))).digest('hex');
			expect({ file, sum: actual }).toEqual({ file, sum });
		}
	});

	// the latest is released too once its plugin version is (frozen until the next version starts as its copy)
	it('lists every version as released, oldest first, but perhaps the latest', () => {
		const released = readFileSync(new URL('SHA256SUMS', dir), 'utf8').trim().split('\n').map((l) => l.split(/\s+/)[1]);
		const files = versions.map((v) => `cms.v${v}.sql`);
		expect([files, files.slice(0, -1)]).toContainEqual(released);
	});
});
