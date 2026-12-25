// The machine version of a published page (node export/publish.js <out> --images alt): a snapshot without
// images, for readers that take text only (crawlers, language models, archives) and a host that should
// carry no copies of the vault's files. Every image of the page's body becomes its alt text, as text; a
// caption stays where it is (the <figcaption> of src/components/site/media-image.tsx), so alt text and
// caption both remain. An image without alt text is decorative and goes, and so
// does React's preload hint of the lead image. The head loses its social image
// (og:image, twitter:card, JSON-LD's image): nothing on the site serves it.
// Own code: nothing upstream knows the app's image markup; the body is parsed with the renderer's own DOM
// (the happy-dom window the publisher passes in), never with a regular expression.
import type { HeadSpec } from '@/seo/head';
import { element } from '@/lib/dom';

/** The images of a snapshot: an <img>, and the box of an image whose URL was not signed yet. */
const IMAGES = 'img, [role="img"][data-media-pending]';

/** `body` (the inside of #root) with each image as a `<span data-cms-alt>` of its alt text. */
export function altImages(body: string, win: Pick<typeof window, 'DOMParser'>): string {
	const doc = new win.DOMParser().parseFromString(`<!doctype html><html><head></head><body>${body}</body></html>`, 'text/html');
	const root = doc.body;
	for (const image of [...root.querySelectorAll(IMAGES)]) {
		const alt = (image.getAttribute(image.tagName === 'IMG' ? 'alt' : 'aria-label') ?? '').trim();
		if (!alt) {
			image.remove();
			continue;
		}
		const text = element(doc, 'span', { textContent: alt });
		text.setAttribute('data-cms-alt', '');
		image.replaceWith(text);
	}
	// React's prerender hints the lead image ahead of the page
	for (const hint of [...root.querySelectorAll('link[rel="preload"][as="image"]')]) hint.remove();
	return root.innerHTML;
}

/** A head without the page's social image. */
export function withoutSocialImage(spec: HeadSpec): HeadSpec {
	const og = Object.fromEntries(Object.entries(spec.og).filter(([key]) => key !== 'og:image' && key !== 'twitter:card' && key !== 'twitter:image'));
	const jsonLd = spec.jsonLd && 'image' in spec.jsonLd ? (Object.fromEntries(Object.entries(spec.jsonLd).filter(([key]) => key !== 'image')) as HeadSpec['jsonLd']) : spec.jsonLd;
	return { ...spec, og, jsonLd };
}
