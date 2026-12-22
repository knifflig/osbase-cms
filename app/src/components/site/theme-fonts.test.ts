// The theme's vault fonts (API 2.4): found in theme_css, written with their signed URLs, never injected
// with their `cms-media:` address.
import { afterEach, describe, expect, it } from 'vitest';
import { injectTheme, withoutVaultFonts } from '@/boot/start';
import { fontFaces, fontKeys } from './theme-fonts';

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

	it('never reach the page with their cms-media: address; a font from an https address stays in the theme', () => {
		injectTheme(withoutVaultFonts(CSS), document);
		const theme = document.getElementById('cms-theme')?.textContent ?? '';
		expect(theme).not.toContain('cms-media:');
		expect(theme).toContain('https://fonts.example/dm-sans.woff2');
		expect(theme).toContain('--font-display:"Lora", sans-serif');
	});
});
