/** The font picker's list (src/ui/settings/font-choices.ts): built-in stacks, then the custom fonts while they are on. */
import { describe, expect, it } from 'vitest';
import { normalizeTheme, THEME_FONT_STACKS } from '../../../src/core/settings/theme';
import { fontFamily, fontLabel, fontOptions } from '../../../src/ui/settings/font-choices';

const theme = (enabled: boolean) =>
	normalizeTheme({
		customFonts: {
			enabled,
			fonts: [
				{ name: 'Lora', source: 'file', file: 'pages/_attachments/Lora.woff2' },
				{ name: 'Mono X', source: 'url', url: 'https://x.example/m.ttf' },
				{ name: 'Empty', source: 'url', url: 'http://x' },
				{ name: 'NoFile', source: 'file' },
			],
		},
	});

describe('fontOptions', () => {
	it('lists Default and the built-in stacks only while custom fonts are off', () => {
		expect(fontOptions(theme(false)).map((o) => o.label)).toEqual(['Default', 'System sans-serif', 'System serif', 'Rounded', 'Humanist', 'Slab serif', 'Monospace']);
	});
	it('adds the custom fonts while they are on, with what they are and their family for the kind of text', () => {
		const o = fontOptions(theme(true), 'code');
		expect(o.slice(7).map((x) => [x.choice, x.detail, x.family])).toEqual([
			['custom:Lora', 'Custom font: pages/_attachments/Lora.woff2', '"Lora", monospace'],
			['custom:Mono X', 'Custom font: https://x.example/m.ttf', '"Mono X", monospace'],
			['custom:Empty', 'Custom font: no address yet', '"Empty", monospace'],
			['custom:NoFile', 'Custom font: no file yet', '"NoFile", monospace'],
		]);
		expect(o[0]!.family).toBe('inherit');
		expect(o[1]!.family).toBe(THEME_FONT_STACKS['system-sans']);
	});
	it('names a choice; a custom font while they are off says so', () => {
		expect(fontLabel(theme(true), 'slab')).toBe('Slab serif');
		expect(fontLabel(theme(true), 'custom:Lora')).toBe('Lora');
		expect(fontLabel(theme(false), 'custom:Lora')).toBe('Lora (custom fonts off)');
		expect(fontFamily('custom:Lora')).toBe('"Lora", sans-serif');
	});
});
