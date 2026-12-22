/** The colour dropdown of the theme: which choice a stored colour shows, and what a choice stores. */
import { describe, expect, it } from 'vitest';
import { themeColor } from '../../../src/core/settings/theme';
import { COLOR_CHOICES, colorChoice, colorLabel, colorValue, pickerHex, SWATCHES, swatchOf } from '../../../src/ui/settings/swatches';

describe('colour choices', () => {
	it('lists Default, the named colours and Custom, in that order', () => {
		const names = Object.values(COLOR_CHOICES);
		expect(names[0]).toBe('Default');
		expect(names[names.length - 1]).toBe('Custom');
		expect(names).toEqual(expect.arrayContaining(['Black', 'White', 'Slate', 'Stone', 'Red', 'Orange', 'Amber', 'Green', 'Teal', 'Blue', 'Indigo', 'Violet', 'Pink']));
	});

	it('every named colour is a distinct hex code the theme accepts', () => {
		const codes = Object.values(SWATCHES).map(([, hex]) => hex);
		expect(new Set(codes).size).toBe(codes.length);
		for (const c of codes) {
			expect(c).toMatch(/^#[0-9a-f]{6}$/);
			expect(themeColor(c)).toBe(c);
		}
	});

	it('a stored value shows as Default, its named colour, or Custom', () => {
		expect(colorChoice('')).toBe('default');
		expect(colorChoice('  ')).toBe('default');
		expect(colorChoice('#2563eb')).toBe('blue');
		expect(colorChoice(' #2563EB ')).toBe('blue');
		expect(colorChoice('#2563ec')).toBe('custom');
		expect(colorChoice('light-dark(#fff, #111)')).toBe('custom');
		// once Custom is picked it stays Custom, also for a named colour's code or nothing yet
		expect(colorChoice('#2563eb', true)).toBe('custom');
		expect(colorChoice('', true)).toBe('custom');
	});

	it('a choice stores the named code, nothing for Default, and keeps the value for Custom', () => {
		expect(colorValue('default', '#123456')).toBe('');
		expect(colorValue('teal', '')).toBe('#0d9488');
		expect(colorValue('custom', 'oklch(60% 0.1 200)')).toBe('oklch(60% 0.1 200)');
		expect(colorValue('nonsense', '#123456')).toBe('#123456');
		// round trip: what a named choice stores shows as that choice
		for (const k of Object.keys(SWATCHES)) expect(colorChoice(colorValue(k, ''))).toBe(k);
	});

	it('the entry summary names the colour or shows its code', () => {
		expect(colorLabel('')).toBe('Default');
		expect(colorLabel('#ffffff')).toBe('White');
		expect(colorLabel(' #abcdef ')).toBe('#abcdef');
		expect(swatchOf('red')).toBeNull();
	});

	it('the picker gets a 6-digit hex code or nothing', () => {
		expect(pickerHex('#ABCDEF')).toBe('#abcdef');
		expect(pickerHex('#abc')).toBe('#aabbcc');
		expect(pickerHex('rgb(0 0 0)')).toBeNull();
		expect(pickerHex('')).toBeNull();
	});
});

describe('every hex form', () => {
	it('the picker shows #rgb, #rgba, #rrggbb and #rrggbbaa as 6 digits; other colours not', async () => {
		const { codeDesc, hasAlpha, ALPHA, CODE_DESC, NOT_HEX } = await import('../../../src/ui/settings/swatches');
		const cases: Array<[string, string | null, boolean]> = [
			['#abc', '#aabbcc', false],
			['#ABCD', '#aabbcc', true],
			['#a1b2c3', '#a1b2c3', false],
			[' #a1b2c3d4 ', '#a1b2c3', true],
			['light-dark(#fff, #000)', null, false],
		];
		for (const [v, hex, alpha] of cases) {
			expect(pickerHex(v)).toBe(hex);
			expect(hasAlpha(v)).toBe(alpha);
			// every form is a colour the settings keep
			expect(themeColor(v)).toBe(v.trim());
			expect(codeDesc(v)).toBe(alpha ? ALPHA : hex === null ? NOT_HEX : CODE_DESC);
		}
		expect(codeDesc('')).toBe(CODE_DESC);
		// a # with 5, 7 or 9 digits, or a letter after them, is no colour at all
		for (const bad of ['#abcde', '#abcdef1', '#abcdef123', '#abcg', 'light-dark(#fff, #00)']) {
			expect(pickerHex(bad)).toBeNull();
			expect(themeColor(bad)).toBe('');
		}
	});
});
