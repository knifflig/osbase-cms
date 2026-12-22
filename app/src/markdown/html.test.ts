// HTML in notes (src/markdown/html.ts): every allowed and every refused case of the allowlist, through the
// real pipeline (src/markdown/pipeline.ts with the HTML plugins).
import { toHtml } from 'hast-util-to-html';
import { describe, expect, it } from 'vitest';
import type { MediaRow } from '@/cms/schemas';
import { cleanStyle, htmlPlugins, vaultName } from './html';
import { hasHtml, parse } from './pipeline';

const labels = { footnotes: 'Footnotes', backToContent: 'Back' };
const KEY = 'u/site/aGVyby1jYXJkLnN2Zw.svg';
const card: MediaRow = { key: KEY, name: 'hero-card.svg', mime: 'image/svg+xml', kind: 'image', alt: 'The card', caption: null, credit: null, width: 480, height: 360, download: null, render: null, version: null };
const render = (body: string, media: MediaRow[] = []) => toHtml(parse(body, [], labels, htmlPlugins(media)));

describe('HTML in notes', () => {
	it('is found in a body only where there is a tag or a comment', () => {
		expect(hasHtml('<div>x</div>')).toBe(true);
		expect(hasHtml('a<br/>b')).toBe(true);
		expect(hasHtml('<!-- note -->')).toBe(true);
		expect(hasHtml('Plain *markdown* and <https://example.com>.')).toBe(false);
		expect(hasHtml('1 < 2 and a -> b')).toBe(false);
	});

	it('is dropped without the HTML plugins, as before', () => {
		expect(toHtml(parse('<div style="color:red">Hi</div>', [], labels))).not.toContain('<div');
	});

	it.each(['div', 'span', 'section', 'p', 'strong', 'em', 'figure', 'figcaption', 'blockquote', 'code', 'pre', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'])('keeps <%s>', (tag) => {
		expect(render(`<${tag} class="x" title="t">Text</${tag}>`)).toMatch(new RegExp(`<${tag}[^>]*class="x"[^>]*title="t"[^>]*>Text</${tag}>`));
	});

	it('keeps lists, tables, details, breaks and links', () => {
		const html = render('<ul><li>a</li></ul><ol><li>b</li></ol><table><tbody><tr><td>c</td></tr></tbody></table><details><summary>More</summary>d</details><p>e<br>f <a href="/en/docs" title="Docs">docs</a></p>');
		expect(html).toContain('<ul><li>a</li></ul>');
		expect(html).toContain('<ol><li>b</li></ol>');
		expect(html).toContain('<table><tbody><tr><td>c</td></tr></tbody></table>');
		expect(html).toContain('<details><summary>More</summary>d</details>');
		expect(html).toContain('e<br>f <a href="/en/docs" title="Docs">docs</a>');
	});

	it('keeps style, class, id, width, height and alt', () => {
		const html = render('<div id="hero" class="hero" style="display: grid; gap: 2rem">x</div><img src="/logo.png" alt="Logo" width="40" height="20">');
		expect(html).toContain('<div id="hero" class="hero" style="display: grid; gap: 2rem">x</div>');
		expect(html).toContain('<img src="/logo.png" alt="Logo" width="40" height="20">');
	});

	it('keeps an id as written, so anchors reach it', () => {
		expect(render('<h2 id="start">Start</h2>')).toContain('<h2 id="start">Start</h2>');
	});

	it.each([
		['script', '<script>alert(1)</script>'],
		['style', '<style>body{display:none}</style>'],
		['iframe', '<iframe src="https://example.com"></iframe>'],
		['object', '<object data="x.swf"></object>'],
		['embed', '<embed src="x.swf">'],
		['svg', '<svg><script>alert(1)</script></svg>'],
		['form', '<form action="https://evil.example"><input name="q"></form>'],
		['template', '<template><img src=x></template>'],
	])('removes <%s> with its content', (tag, html) => {
		const out = render(`${html}\n\nafter`);
		expect(out).not.toContain(`<${tag}`);
		expect(out).not.toContain('alert');
		expect(out).toContain('after');
	});

	it('removes an unknown element but keeps its text', () => {
		expect(render('<marquee>moving</marquee>')).toBe('<p>moving</p>');
	});

	it('removes on* attributes', () => {
		const out = render('<div onclick="alert(1)" onmouseover="alert(2)">x</div><img src="/a.png" onerror="alert(3)">');
		expect(out).not.toMatch(/on(click|mouseover|error)/);
		expect(out).toContain('<div>x</div>');
	});

	it('removes javascript:, vbscript: and data: URLs', () => {
		const out = render('<a href="javascript:alert(1)">a</a><a href="  JaVaScRiPt:alert(1)">b</a><a href="vbscript:x">c</a><img src="data:image/png;base64,AAAA" alt="d">');
		expect(out).not.toMatch(/javascript|vbscript|data:/i);
		expect(out).toContain('<a>a</a>');
	});

	it('keeps relative, anchor, https, mailto and tel links', () => {
		const out = render('<a href="docs/how-to">1</a><a href="#grow">2</a><a href="https://github.com/knifflig/osbase-cms">3</a><a href="mailto:a@b.c">4</a><a href="tel:+491">5</a>');
		for (const href of ['docs/how-to', '#grow', 'https://github.com/knifflig/osbase-cms', 'mailto:a@b.c', 'tel:+491']) expect(out).toContain(`href="${href}"`);
	});

	it('keeps an image from another host only as its src (the body never loads it, src/markdown/body.tsx)', () => {
		expect(render('<img src="https://tracker.example/pixel.png" alt="p">')).toContain('src="https://tracker.example/pixel.png"');
	});

	it('removes reserved ids of the app', () => {
		expect(render('<div id="root">a</div><div id="main">b</div>')).toBe('<div>a</div><div>b</div>');
	});

	it('removes comments and doctypes', () => {
		expect(render("<!-- hidden -->\n\nshown").trim()).toBe('<p>shown</p>');
	});

	it('keeps markdown between HTML blocks, and the markdown itself', () => {
		const out = render('<div style="display: grid; grid-template-columns: 1fr 1fr">\n<div>\n\n## Write in Obsidian\n\nPublish **on your site**.\n\n</div>\n<div>\n\n![[hero-card.svg]]\n\n</div>\n</div>\n\n- [x] done');
		expect(out).toContain('<div style="display: grid; grid-template-columns: 1fr 1fr">');
		expect(out).toContain('<h2 id="write-in-obsidian">Write in Obsidian</h2>');
		expect(out).toContain('<strong>on your site</strong>');
		expect(out).toContain('<input type="checkbox" checked disabled>');
	});

	it('keeps the markdown footnotes and callouts', () => {
		const out = render('<span>x</span> A note.[^1]\n\n> [!tip] Hot\n> Bake.\n\n[^1]: The note.');
		expect(out).toContain('id="user-content-fn-1"');
		expect(out).toContain('href="#user-content-fn-1"');
		expect(out).toContain('data-callout="tip"');
		expect(out).toContain('class="callout"');
	});
});

describe('the style filter', () => {
	it.each([
		'color: var(--signal)',
		'font-family: Georgia, serif',
		'font-size: 48px',
		'line-height: 1.15',
		'background-color: #1b242c',
		'background: linear-gradient(90deg, red, blue)',
		'margin: 0 auto',
		'padding-inline: 1rem',
		'gap: 2rem',
		'display: grid',
		'grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr))',
		'flex-wrap: wrap',
		'align-items: center',
		'width: 100%',
		'max-width: 40rem',
		'aspect-ratio: 4 / 3',
		'border-bottom: 1.5px solid #8c3b19',
		'border-radius: var(--radius)',
		'text-align: center',
		'text-decoration: none',
		'opacity: 0.8',
		'transform: rotate(-4deg)',
		'transition: transform 200ms ease',
		'animation: float 6s ease-in-out infinite',
		'position: relative',
		'--accent: #8c3b19',
	])('keeps %s', (declaration) => {
		expect(cleanStyle(declaration)).toBe(declaration);
	});

	it.each([
		['url()', 'background: url(https://tracker.example/p.png)'],
		['url() in another property', 'border-image: url(x.png)'],
		['image-set()', 'background-image: image-set("a.png" 1x)'],
		['expression()', 'width: expression(alert(1))'],
		['javascript:', 'background: javascript:alert(1)'],
		['@import', 'color: @import "x"'],
		['an escape', 'background: u\\72l(x)'],
		['a comment', 'color: red /* hidden */'],
		['position: fixed', 'position: fixed'],
		['position: absolute', 'position: absolute'],
		['position: sticky', 'position: sticky'],
		['z-index', 'z-index: 99'],
		['an unknown property', 'behavior: url(x.htc)'],
		['content', 'content: "x"'],
		['pointer-events', 'pointer-events: none'],
		['an empty value', 'color:'],
	])('removes %s', (_, declaration) => {
		expect(cleanStyle(declaration)).toBe('');
	});

	it('keeps the allowed declarations of a mixed style, in order', () => {
		expect(cleanStyle('color: #2c353d; position: fixed; font-size: 16px; background: url(x)')).toBe('color: #2c353d; font-size: 16px');
	});

	it('splits only at semicolons outside quotes and brackets', () => {
		expect(cleanStyle(`font-family: "A;B", serif; color: red`)).toBe(`font-family: "A;B", serif; color: red`);
	});

	it('drops a style attribute with nothing left', () => {
		expect(render('<div style="position: fixed">x</div>')).toBe('<div>x</div>');
	});
});

describe('vault images in HTML', () => {
	it('takes the name of a vault file from a src', () => {
		expect(vaultName('hero-card.svg')).toBe('hero-card.svg');
		expect(vaultName('_attachments/hero%20card.svg')).toBe('hero card.svg');
		expect(vaultName('https://example.com/a.svg')).toBeNull();
		expect(vaultName('/logo.png')).toBeNull();
		expect(vaultName('//cdn.example/a.png')).toBeNull();
		expect(vaultName('folder/no-extension')).toBeNull();
	});

	it("becomes an embed of the page's file of that name, with its own style and size", () => {
		const out = render('<img src="hero-card.svg" alt="Card" style="width: 100%; transform: rotate(-3deg)" class="card" width="480" height="360">', [card]);
		expect(out).toContain(`<cms-media mediaKey="${KEY}"`);
		expect(out).toContain('alt="Card"');
		expect(out).toContain('style="width: 100%; transform: rotate(-3deg)"');
		expect(out).toContain('class="card"');
		expect(out).not.toContain('<img');
	});

	it('becomes an embed looked up by name when the page has no file of that name', () => {
		const out = render('<img src="hero-card.svg" alt="Card">');
		expect(out).toContain('vaultName="hero-card.svg"');
		expect(out).not.toContain("mediaKey");
	});

	it('stays an <img> for an address of the site', () => {
		expect(render('<img src="/logo.png" alt="L">', [card])).toContain('<img src="/logo.png" alt="L">');
	});
});
