import { afterEach, describe, expect, it } from 'vitest';
import { addCopies, copyOf, readPageCopies, setCopyResolver } from './copies';

const row = (key: string, version: string | null) => ({ key, download: null, version });

describe('published copies', () => {
	afterEach(() => document.getElementById('cms-media')?.remove());

	it('stand in for a file only while its content is the copied one', () => {
		addCopies({ 'u/s/a.jpg': ['"v1"', 'media/a1.jpg'], 'u/s/b.svg': ['', 'media/b.svg'] });
		expect(copyOf(row('u/s/a.jpg', '"v1"'))).toBe('media/a1.jpg');
		// changed since the publish: signed as usual
		expect(copyOf(row('u/s/a.jpg', '"v2"'))).toBeUndefined();
		// an SVG is never copied (a file of the site's origin would run its scripts there): signed as usual
		expect(copyOf(row('u/s/b.svg', null))).toBeUndefined();
		expect(copyOf(row('u/s/c.jpg', null))).toBeUndefined();
	});

	it('takes only addresses inside the copies folder, and ignores a broken list', () => {
		addCopies({ x: ['', 'https://elsewhere.example/x.jpg'], y: ['', '../y.jpg'], z: 'media/z.jpg' });
		expect(copyOf(row('x', null))).toBeUndefined();
		expect(copyOf(row('y', null))).toBeUndefined();
		expect(copyOf(row('z', null))).toBeUndefined();
		document.head.insertAdjacentHTML('beforeend', '<script type="application/json" id="cms-media">{not json</script>');
		expect(() => readPageCopies(document)).not.toThrow();
	});

	it("reads the page's own list", () => {
		document.head.insertAdjacentHTML('beforeend', '<script type="application/json" id="cms-media">{"u/s/d.jpg":["v","media/d.jpg"]}</script>');
		readPageCopies(document);
		expect(copyOf(row('u/s/d.jpg', 'v'))).toBe('media/d.jpg');
	});

	it('can be told how to find copies (the publisher names one for every file)', () => {
		setCopyResolver((r) => `media/${r.key}`);
		expect(copyOf(row('q.jpg', null))).toBe('media/q.jpg');
	});
});
