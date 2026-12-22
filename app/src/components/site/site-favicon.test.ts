import { describe, expect, it } from 'vitest';
import { applyFavicon, emojiFavicon, faviconOf } from './site-favicon';

describe('the site favicon', () => {
	it('draws an emoji, keeps a URL and leaves files and icon names to others', () => {
		expect(faviconOf('🥐')).toBe(emojiFavicon('🥐'));
		expect(decodeURIComponent(emojiFavicon('🥐'))).toContain('>🥐</text>');
		expect(faviconOf('https://example.com/i.png')).toBe('https://example.com/i.png');
		expect(faviconOf('u/site/aWNvbg.png')).toBeNull();
		expect(faviconOf('globe-check')).toBeNull();
		expect(faviconOf(null)).toBeNull();
	});
	it('writes one link rel=icon', () => {
		applyFavicon('data:image/svg+xml,a');
		applyFavicon('data:image/svg+xml,b');
		const links = document.head.querySelectorAll('link[rel="icon"]');
		expect(links).toHaveLength(1);
		expect(links[0]?.getAttribute('href')).toBe('data:image/svg+xml,b');
	});
});
