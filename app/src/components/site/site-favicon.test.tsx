import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import type { Shell } from '@/cms/contract';
import { applyFavicon, emojiFavicon, faviconOf, SiteFavicon } from './site-favicon';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Site = Shell['sites'][number];
const icons = () => document.head.querySelectorAll('link[rel="icon"]');

afterEach(() => {
	for (const link of icons()) link.remove();
});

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
		expect(icons()).toHaveLength(1);
		expect(icons()[0]?.getAttribute('href')).toBe('data:image/svg+xml,b');
	});
	it('undoes itself: removes the link it made, or gives the earlier href back', () => {
		applyFavicon('a.png')();
		expect(icons()).toHaveLength(0);
		const own = Object.assign(document.createElement('link'), { rel: 'icon' });
		own.setAttribute('href', 'own.png');
		document.head.append(own);
		applyFavicon('b.png')();
		expect(own.getAttribute('href')).toBe('own.png');
	});
	it('takes the favicon out of the document when the site clears it', async () => {
		const element = document.createElement('div');
		const root = createRoot(element);
		const site = (favicon: string | null) => ({ favicon }) as Site;
		await act(async () => root.render(<SiteFavicon site={site('🥐')} />));
		expect(icons()[0]?.getAttribute('href')).toBe(emojiFavicon('🥐'));
		await act(async () => root.render(<SiteFavicon site={site(null)} />));
		expect(icons()).toHaveLength(0);
		await act(async () => root.render(<SiteFavicon site={site('https://example.com/i.png')} />));
		await act(async () => root.render(<SiteFavicon site={undefined} />));
		expect(icons()).toHaveLength(0);
		root.unmount();
	});
});
