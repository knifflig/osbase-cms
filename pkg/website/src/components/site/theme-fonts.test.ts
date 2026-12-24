// The theme's vault fonts (API 2.4): found in theme_css, written with their signed URLs, never injected
// with their `cms-media:` address.
import { afterEach, describe, expect, it } from 'vitest';
import { injectTheme, withoutVaultFonts } from '@/boot/start';
import { adoptedCss, adoptSheet, fontFaces, fontKeys, fontRow } from './theme-fonts';

const KEY = 'u/site/TG9yYS53b2ZmMg.woff2';
const CSS = [
	`@font-face{font-family:"Lora";src:url("cms-media:${KEY}") format("woff2");font-display:swap}`,
	'@font-face{font-family:"DM Sans";src:url("https://fonts.example/dm-sans.woff2") format("woff2");font-display:swap}',
	':root{--font-display:"Lora", sans-serif;--font-body:"DM Sans", sans-serif}',
].join('\n');

afterEach(() => {
	document.head.innerHTML = '';
});

describe('the theme\'s vault fonts', () => {
	it('are found by their cms-media: address', () => {
		expect(fontKeys(CSS)).toEqual([KEY]);
		expect(fontKeys(':root{--ink:red}')).toEqual([]);
	});

	it('are written with their signed URL; a font that cannot be signed is left out', () => {
		const faces = fontFaces(CSS, (key) => (key === KEY ? 'https://db.example/storage/v1/object/sign/vault-attachments/x?token=t' : null));
		expect(faces).toBe('@font-face{font-family:"Lora";src:url("https://db.example/storage/v1/object/sign/vault-attachments/x?token=t") format("woff2");font-display:swap}');
		expect(fontFaces(CSS, () => null)).toBe('');
	});

	it("are signed only in the generated rules at the theme's start: a cms-media: later in the CSS stays unsigned", () => {
		const later = `${CSS}\n@font-face{font-family:"Late";src:url("cms-media:u/site/late.woff2") format("woff2")}\n.x{background:url("cms-media:u/site/bg.png")}`;
		expect(fontKeys(later)).toEqual([KEY]);
		const asked: string[] = [];
		const faces = fontFaces(later, (key) => {
			asked.push(key);
			return 'https://db.example/signed';
		});
		expect(asked).toEqual([KEY]);
		expect(faces).not.toContain('Late');
		expect(faces).not.toContain('bg.png');
		// a rule after another kind of line is not one of the generated ones either
		expect(fontKeys(`:root{--ink:red}\n@font-face{font-family:"Lora";src:url("cms-media:${KEY}") format("woff2");font-display:swap}`)).toEqual([]);
	});

	it.each([
		["$'", "u/site/a$'.woff2"],
		['$&', 'u/site/a$&.woff2'],
		['a quote', 'u/site/a\'b.woff2'],
		['a space', 'u/site/a b.woff2'],
		['a .. segment', 'u/../other/a.woff2'],
		['an empty segment', 'u//a.woff2'],
	])('refuse a key with %s', (_, key) => {
		const css = `@font-face{font-family:"X";src:url("cms-media:${key}") format("woff2");font-display:swap}\n:root{}`;
		expect(fontKeys(css)).toEqual([]);
		expect(fontFaces(css, () => 'https://db.example/signed')).toBe('');
	});

	it("write a signed URL with $' or $& as it is (no replacement patterns)", () => {
		const signed = "https://db.example/x?token=$'$&$`";
		expect(fontFaces(CSS, () => signed)).toBe(`@font-face{font-family:"Lora";src:url(${JSON.stringify(signed)}) format("woff2");font-display:swap}`);
	});

	it("are asked for with the key's path segments encoded in the Storage address", () => {
		expect(fontRow(KEY).download).toBe(`object/authenticated/vault-attachments/${KEY}`);
		expect(fontRow('u/site/a%2Fb.woff2').download).toBe('object/authenticated/vault-attachments/u/site/a%252Fb.woff2');
	});

	it('never reach the page with their cms-media: address; a font from an https address stays in the theme', () => {
		injectTheme(withoutVaultFonts(CSS), document);
		const theme = document.getElementById('cms-theme')?.textContent ?? '';
		expect(theme).not.toContain('cms-media:');
		expect(theme).toContain('https://fonts.example/dm-sans.woff2');
		expect(theme).toContain('--font-display:"Lora", sans-serif');
	});

	it('adds the signed rules as a constructed stylesheet, without a <style> element, and takes them away again', () => {
		const before = document.adoptedStyleSheets.length;
		const remove = adoptSheet(document, '@font-face{font-family:"Lora";src:url("https://x/a.woff2") format("woff2")}');
		expect(document.adoptedStyleSheets).toHaveLength(before + 1);
		expect(adoptedCss(document)).toContain('https://x/a.woff2');
		expect(document.querySelectorAll('style')).toHaveLength(0);
		remove();
		expect(document.adoptedStyleSheets).toHaveLength(before);
		expect(adoptedCss(document)).not.toContain('https://x/a.woff2');
	});
});
