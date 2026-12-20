import { describe, expect, it } from 'vitest';
import { applyDiscovery, discoverItems, needsChoice, targetKey } from '../../../src/core/menus';

describe('Autodiscover', () => {
	const found = [{ label: '', target: 'pages/Guide/Install.md' }, { label: '', target: 'pages/Guide/Configure.md' }];
	const inGuide = (t: string) => targetKey(t).startsWith('pages/guide/');

	it('compares targets as notes: case, [[ ]], an alias and .md do not count', () => {
		expect(['[[pages/Guide/Install|Setup]]', 'pages/guide/install.md', ' pages/Guide/Install '].map(targetKey)).toEqual(['pages/guide/install', 'pages/guide/install', 'pages/guide/install']);
	});

	it('an empty list takes everything found, in its order, with no question', () => {
		const d = discoverItems([], found, inGuide);
		expect(needsChoice(d)).toBe(false);
		expect(applyDiscovery([], d, { remove: false, overwrite: false })).toEqual(found);
	});

	it('adds new entries after the existing ones and keeps those found again', () => {
		const existing = [{ label: '', target: 'pages/Guide/Configure.md' }, { label: 'Elsewhere', target: 'https://x.example' }];
		const d = discoverItems(existing, found, inGuide);
		// a hand-made entry outside the folder is never missing
		expect(d).toEqual({ added: [found[0]], missing: [], changed: [] });
		expect(applyDiscovery(existing, d, { remove: true, overwrite: true })).toEqual([...existing, found[0]]);
	});

	it('asks before removing a gone entry or overwriting a changed label, and does only what was chosen', () => {
		const existing = [{ label: 'Old', target: 'pages/Guide/Removed.md' }, { label: 'Set up', target: '[[pages/Guide/Configure]]' }];
		const d = discoverItems(existing, found, inGuide);
		expect(d.missing).toEqual([existing[0]]);
		expect(d.changed).toEqual([{ item: existing[1], found: found[1] }]);
		expect(needsChoice(d)).toBe(true);
		expect(applyDiscovery(existing, d, { remove: false, overwrite: false })).toEqual([...existing, found[0]]);
		expect(applyDiscovery(existing, d, { remove: true, overwrite: false })).toEqual([existing[1], found[0]]);
		expect(applyDiscovery(existing, d, { remove: true, overwrite: true })).toEqual([{ label: '', target: '[[pages/Guide/Configure]]' }, found[0]]);
		// the input lists stay as they were
		expect(existing[1]!.label).toBe('Set up');
	});
});
