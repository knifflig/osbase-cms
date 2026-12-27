// The machine version's snapshot (src/export/alt.ts): images as their alt text, captions kept, no social image.
import { describe, expect, it } from 'vitest';
import type { HeadSpec } from '@/seo/head';
import { altImages, withoutSocialImage } from './alt';

describe('the machine version of a snapshot', () => {
	it('shows each image as its alt text, keeps its caption and drops a decorative one', () => {
		const body = [
			'<link rel="preload" as="image" href="media/abc.jpg" fetchpriority="high">',
			'<p>Before <img src="media/abc.jpg" alt="A loaf on a board" loading="lazy"> after</p>',
			'<figure class="space-y-2"><img src="media/def.png" alt="The starter"><figcaption>Day three<small>Photo: Ana</small></figcaption></figure>',
			'<a href="/en"><img src="data:image/svg+xml,%3Csvg%3E" alt=""></a>',
			'<span role="img" aria-label="Still signing" data-media-pending=""></span>',
		].join('');
		const out = altImages(body, window);
		expect(out).not.toContain('<img');
		expect(out).not.toContain('media/');
		expect(out).not.toContain('data:image');
		expect(out).toContain('<p>Before <span data-cms-alt="">A loaf on a board</span> after</p>');
		expect(out).toContain('<figure class="space-y-2"><span data-cms-alt="">The starter</span><figcaption>Day three<small>Photo: Ana</small></figcaption></figure>');
		expect(out).toContain('<a href="/en"></a>');
		expect(out).toContain('<span data-cms-alt="">Still signing</span>');
	});

	it('escapes alt text as text', () => {
		expect(altImages('<img src="x.png" alt="&lt;b&gt;bold&lt;/b&gt; &amp; co">', window)).toBe('<span data-cms-alt="">&lt;b&gt;bold&lt;/b&gt; &amp; co</span>');
	});

	it('takes the social image out of the head', () => {
		const spec: HeadSpec = {
			title: 't',
			description: null,
			canonical: null,
			alternates: [],
			robots: null,
			og: { 'og:title': 't', 'og:image': 'https://img.example/a.jpg', 'twitter:card': 'summary_large_image' },
			jsonLd: { '@context': 'https://schema.org', '@type': 'WebPage', name: 't', image: 'https://img.example/a.jpg' },
			feed: null,
		};
		const out = withoutSocialImage(spec);
		expect(out.og).toEqual({ 'og:title': 't' });
		expect(out.jsonLd).toEqual({ '@context': 'https://schema.org', '@type': 'WebPage', name: 't' });
	});
});
