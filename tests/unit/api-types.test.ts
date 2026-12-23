// supabase/types.ts must describe the API that supabase/tests/050_contract.sql pins: the same views with
// the same columns, the same functions.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const types = readFileSync('supabase/types.ts', 'utf8');
const contract = readFileSync('supabase/tests/050_contract.sql', 'utf8');

function typeViews(): Record<string, string[]> {
	const views = types.slice(types.indexOf('    Views: {'), types.indexOf('    Functions: {'));
	const out: Record<string, string[]> = {};
	for (const m of views.matchAll(/^ {6}(cms_\w+): \{\n {8}Row: \{\n([\s\S]*?)\n {8}\}/gm)) {
		out[m[1]!] = [...m[2]!.matchAll(/^ {10}(\w+):/gm)].map((c) => c[1]!).sort();
	}
	return out;
}

function contractViews(): Record<string, string[]> {
	const out: Record<string, string[]> = {};
	for (const m of contract.matchAll(/columns_are\('public', '(cms_\w+)', array\[([\s\S]*?)\]/g)) {
		out[m[1]!] = [...m[2]!.matchAll(/'(\w+)'/g)].map((c) => c[1]!).sort();
	}
	return out;
}

describe('supabase/types.ts', () => {
	it('has the views and columns of the contract test', () => {
		expect(Object.keys(contractViews()).length).toBeGreaterThan(5);
		expect(typeViews()).toEqual(contractViews());
	});
	it('has the functions of the contract test', () => {
		const fns = [...types.slice(types.indexOf('    Functions: {')).matchAll(/^ {6}(cms_\w+):/gm)].map((m) => m[1]).sort();
		const list = contract.slice(contract.indexOf("'the views of the API'"), contract.indexOf("'the functions of the API'"));
		const pinned = [...list.matchAll(/'(cms_\w+)\(/g)].map((m) => m[1]).sort();
		expect(pinned).toContain('cms_resolve');
		expect(fns).toEqual(pinned);
	});
});
