import type { Root as Hast } from 'hast';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { IntlProvider } from 'use-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { initCms } from '@/cms/client';
import type { LinkRow, MediaRow } from '@/cms/schemas';
import { RouterContext } from '@/router/context';
import { createRouter } from '@/router/router';
import { cmsFetch, config, crumbShell } from '@/test/cms';
import en from '@/messages/en.json';
import { MarkdownBody } from './body';
import { headingsOf } from './headings';
import { parseWikilink } from './obsidian';
import { parse } from './pipeline';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const labels = { footnotes: 'Footnotes', backToContent: 'Back' };
const KEY = 'u/site/b3Zlbi5qcGc.jpg';
const row = (r: Partial<LinkRow>): LinkRow => ({ source: '/en/post', kind: 'link', position: 0, target: null, heading: null, label: null, size: null, path: null, media: null, url: null, ...r });
const links: LinkRow[] = [
	row({ kind: 'embed', position: 1, target: 'ovens.jpg', media: KEY, label: 'Loaves in the oven' }),
	row({ kind: 'embed', position: 1, target: 'ovens.jpg', media: KEY, label: 'Loaves in the oven' }),
	row({ position: 2, target: 'Focaccia', path: '/en/recipes/focaccia' }),
	row({ position: 3, target: 'Ovens', heading: 'Wood fire', path: '/en/guide/ovens' }),
	row({ position: 4, target: 'Secret' }),
	row({ position: 5, target: 'flours.md', path: '/en/guide/flours' }),
	row({ position: 6, target: 'Focaccia', path: '/en/recipes/focaccia' }),
];
const media: MediaRow = { key: KEY, name: 'ovens.jpg', mime: 'image/jpeg', kind: 'image', alt: 'Ovens', caption: 'Our old oven', credit: 'Photo: someone', width: 1600, height: 1000, download: `storage/v1/object/authenticated/vault-attachments/${KEY}`, render: null, version: null };

const body = [
	'Intro with ![[ovens.jpg|300]] inline and ==a highlight== and a note.^[Inline footnote]',
	'![[ovens.jpg]]',
	'See [[Focaccia]], [[Ovens#Wood fire|the ovens]], [[Secret]] and [the flours](flours.md).',
	'Jump to [[#Setup]]. %%hidden remark%% Visible.',
	'%% a block',
	'comment %%',
	'> [!tip]- Bake *hot*\n> Preheat for an hour.',
	'> [!warning]\n> No title here.',
	'## Setup',
	'```ts\nconst a = 1;\n```',
	'<script>alert(1)</script>',
	'<img src=x onerror="alert(1)">',
	'`[[Not a link]]` and ![remote](https://tracker.example/pixel.png)',
	'| a | b |\n|---|---|\n| [[Focaccia\\|bread]] | 2 |',
].join('\n\n');

const html = (tree: Hast) => JSON.stringify(tree);

describe('the markdown pipeline', () => {
	it('parses wikilinks into their parts', () => {
		expect(parseWikilink('Note#Head|Label')).toEqual({ path: 'Note', heading: 'Head', alias: 'Label' });
		expect(parseWikilink('#Only')).toEqual({ path: '', heading: 'Only', alias: null });
		expect(parseWikilink('Note#^block')).toEqual({ path: 'Note', heading: 'block', alias: null });
	});

	it('resolves links and embeds through cms_links, and drops raw HTML', () => {
		const tree = parse(body, links, labels);
		const json = html(tree);
		expect(json).toContain('"href":"/en/recipes/focaccia"');
		expect(json).toContain('"href":"/en/guide/ovens#wood-fire"');
		expect(json).toContain('"href":"/en/guide/flours"');
		expect(json).toContain('"href":"#setup"');
		expect(json).toContain('"tagName":"cms-media"');
		expect(json).toContain('"tagName":"mark"');
		expect(json).not.toContain('hidden remark');
		expect(json).not.toContain('a block');
		expect(json).not.toContain('<script>');
		expect(json).not.toContain('onerror');
		expect(json).toContain('[[Not a link]]');
		expect(json).toContain('Inline footnote');
		expect(headingsOf(tree)).toEqual([{ depth: 2, text: 'Setup', id: 'setup' }]);
	});
});

let root: Root | undefined;
afterEach(() => {
	act(() => root?.unmount());
	vi.unstubAllGlobals();
	document.body.innerHTML = '';
});

describe('the markdown body', () => {
	it('renders links, embeds, callouts, code and tables as React elements, and signs the images', async () => {
		const { fetch, calls } = cmsFetch([
			(url, init) => {
				if (!url.pathname.includes('/storage/v1/object/sign/')) return undefined;
				const { paths } = JSON.parse(String(init?.body)) as { paths: string[] };
				return new Response(JSON.stringify(paths.map((path) => ({ path, signedURL: `/object/sign/vault-attachments/${path}?token=t` }))));
			},
		]);
		vi.stubGlobal('fetch', fetch);
		initCms(config, crumbShell());
		const router = createRouter(window);
		const element = document.createElement('div');
		document.body.append(element);
		root = createRoot(element);
		const tree = parse(body, links, labels);
		await act(async () =>
			root?.render(
				<RouterContext value={router}>
					<IntlProvider locale="en" messages={en}>
						<MarkdownBody tree={tree} media={new Map([[KEY, media]])} />
					</IntlProvider>
				</RouterContext>,
			),
		);
		await vi.waitFor(() => expect(element.querySelector('img')).not.toBeNull());
		const prose = element.querySelector('.prose');
		expect(prose?.querySelector('a[href="/en/recipes/focaccia"]')?.textContent).toBe('Focaccia');
		expect(prose?.querySelector('a[href="/en/guide/ovens#wood-fire"]')?.textContent).toBe('the ovens');
		expect(prose?.textContent).toContain('Secret');
		expect(prose?.querySelector('a[href*="Secret"]')).toBeNull();
		// the embed: its own block with intrinsic size, alt and caption; the inline one has no |300 alt
		const images = [...element.querySelectorAll('img')];
		expect(images[0]?.getAttribute('src')).toBe(`https://cms.example/storage/v1/object/sign/vault-attachments/${KEY}?token=t`);
		expect(images[0]?.getAttribute('width')).toBe('1600');
		expect(images[0]?.getAttribute('loading')).toBe('lazy');
		expect(images.map((i) => i.alt)).toContain('Loaves in the oven');
		expect(images.map((i) => i.alt)).not.toContain('300');
		expect(prose?.querySelector('p > figure')).toBeNull();
		expect(prose?.querySelector('figcaption')?.textContent).toContain('Our old oven');
		// one signing request for every image of the body
		expect(calls.filter((c) => c.url.includes('/storage/v1/object/sign/'))).toHaveLength(1);
		// callouts
		const tip = prose?.querySelector('details.callout[data-callout="tip"]');
		expect(tip?.querySelector('summary')?.textContent).toBe('Bake hot');
		expect(tip?.textContent).toContain('Preheat for an hour.');
		expect(prose?.querySelector('aside.callout[data-callout="warning"] .callout-title')?.textContent).toBe('Warning');
		// code: a copy button; a table in a scrolling region; a remote image becomes a link
		expect(prose?.querySelector('pre code')?.textContent).toContain('const a = 1;');
		expect(prose?.querySelector('button')?.textContent).toBe('Copy code');
		expect(prose?.querySelector('[role="region"] table a[href="/en/recipes/focaccia"]')?.textContent).toBe('bread');
		expect(prose?.querySelector('img[src*="tracker"]')).toBeNull();
		expect(prose?.querySelector('a[href="https://tracker.example/pixel.png"]')).not.toBeNull();
		expect(prose?.querySelector('script')).toBeNull();
		expect(prose?.querySelector('mark')?.textContent).toBe('a highlight');
		expect(prose?.querySelector('[data-footnotes], section.footnotes')?.textContent).toContain('Inline footnote');
	});

	it('highlights a code block with Shiki after it rendered', async () => {
		const { highlight, languageOf } = await import('./highlight');
		expect(languageOf('ts')).toBe('typescript');
		expect(languageOf('brainfuck')).toBeNull();
		const tree = await highlight('const a = 1;', 'ts');
		expect(JSON.stringify(tree)).toContain('--shiki-light');
		expect(await highlight('x', 'nope')).toBeNull();
	});
});
