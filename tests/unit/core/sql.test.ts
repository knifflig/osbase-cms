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

	// The latest version is frozen once a plugin release ships it: when manifest.json's version has a
	// dated CHANGELOG section, users run the bundled SQL, so it must be in SHA256SUMS. Before that it
	// may still change. Every older version is frozen.
	it('lists every version but the latest as released, and the latest once the plugin ships it', () => {
		const released = readFileSync(new URL('SHA256SUMS', dir), 'utf8').trim().split('\n').map((l) => l.split(/\s+/)[1]);
		const all = versions.map((v) => `cms.v${v}.sql`);
		const root = new URL('../../../', import.meta.url);
		const { version } = JSON.parse(readFileSync(new URL('manifest.json', root), 'utf8')) as { version: string };
		const changelog = readFileSync(new URL('CHANGELOG.md', root), 'utf8');
		const shipped = new RegExp(`^## \\[${version.replace(/\./g, '\\.')}\\] - \\d{4}-\\d{2}-\\d{2}`, 'm').test(changelog);
		if (shipped) expect(released).toEqual(all);
		else expect([all, all.slice(0, -1)]).toContainEqual(released);
	});
});
