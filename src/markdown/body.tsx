// An entry's body as the page's prose (ported from the starter's components/cms/markdown-body.tsx):
// the hast tree (src/markdown/pipeline.ts) becomes React elements with hast-util-to-jsx-runtime, never an
// HTML string. Links to CMS pages are this site's hrefs (the router turns their clicks into client
// navigations); embeds are CMS files, signed in one batch with the page's other images; wide tables
// scroll in a focusable region; code blocks get a copy button and are highlighted on demand. A markdown
// image from another host would make the reader's browser contact it (privacy): a link instead.
import type { Element, ElementContent, Root as Hast } from 'hast';
import { toJsxRuntime, type Components } from 'hast-util-to-jsx-runtime';
import type { ComponentProps, CSSProperties } from 'react';
import { Fragment, jsx, jsxs } from 'react/jsx-runtime';
import { useTranslations } from 'use-intl';
import { CmsMedia, NamedMedia } from '@/components/site/cms-media';
import { CodeBlock } from '@/components/site/code-block';
import { cms } from '@/cms/client';
import type { MediaRow } from '@/cms/schemas';
import { useRouter } from '@/router/context';

/** Whether a URL is this site's or its Supabase project's (anything else is never loaded). */
export function isOwnHost(url: string, origins: readonly string[]): boolean {
	if (url.startsWith('/') && !url.startsWith('//')) return true;
	try {
		const origin = new URL(url).origin;
		return origins.some((o) => new URL(o).origin === origin);
	} catch {
		// not a URL at all
		return false;
	}
}

/**
 * How a URL from a note may be used: `site` (a CMS address or an anchor of this page), `web` (http(s),
 * mailto:, tel:, or relative), or null for any other scheme (data:, javascript:, vbscript:, …), which is
 * shown as text. Control characters and spaces are ignored, as browsers ignore them in a scheme.
 */
export function urlKind(url: string): 'site' | 'web' | null {
	// eslint-disable-next-line no-control-regex -- control characters are exactly what is removed
	const clean = url.replace(/[\u0000-\u0020]/g, '');
	if ((clean.startsWith('/') && !clean.startsWith('//')) || clean.startsWith('#')) return 'site';
	if (/^(https?|mailto|tel):/i.test(clean) || clean.startsWith('//')) return 'web';
	return /^[a-z][a-z0-9+.-]*:/i.test(clean) ? null : 'web';
}

const textOf = (node: ElementContent): string => (node.type === 'text' ? node.value : node.type === 'element' ? node.children.map(textOf).join('') : '');

/** The text and fence language of a <pre><code class="language-x">. */
function codeOf(pre: Element | undefined): { code: string; lang: string | null } {
	const code = pre?.children.find((c): c is Element => c.type === 'element' && c.tagName === 'code');
	const classes = code?.properties.className;
	const lang = (Array.isArray(classes) ? classes : []).map(String).find((c) => c.startsWith('language-'))?.slice('language-'.length) ?? null;
	return { code: code ? textOf(code).replace(/\n$/, '') : '', lang };
}

/** Props without hast-util-to-jsx-runtime's `node` (passNode), which is no DOM attribute. */
function withoutNode<T extends { node?: unknown }>(props: T): Omit<T, 'node'> {
	const copy = { ...props };
	delete copy.node;
	return copy;
}

export function MarkdownBody({ tree, media }: { tree: Hast; media: ReadonlyMap<string, MediaRow> }) {
	const t = useTranslations();
	const router = useRouter();
	const origins = [window.location.origin, cms().config.supabaseUrl];
	const components = {
		a: ({ href = '', children, ...rest }: ComponentProps<'a'> & { node?: Element }) => {
			const props = withoutNode(rest);
			const kind = urlKind(href);
			if (!kind) return <span>{children}</span>;
			if (kind === 'site' && href.startsWith('/'))
				return (
					<a href={router.href(href)} {...props}>
						{children}
					</a>
				);
			const external = /^https?:/.test(href);
			return (
				<a href={href} {...props} {...(external && { rel: 'noopener' })}>
					{children}
					{external && <span className="sr-only"> {t('Entry.external')}</span>}
				</a>
			);
		},
		img: ({ src, alt = '' }: ComponentProps<'img'>) => {
			const url = typeof src === 'string' ? src : '';
			if (url && urlKind(url) && isOwnHost(url, origins)) return <img src={url} alt={alt} loading="lazy" decoding="async" className="h-auto max-w-full rounded-lg" />;
			const label = t('Entry.imageUnavailable', { alt: alt || (/^data:/i.test(url) ? '' : url) });
			// only a web address becomes a link (data: and other schemes stay text)
			if (!/^(https?:)?\/\//i.test(url)) return <span>{label}</span>;
			return (
				<a href={url} rel="noopener">
					{label}
					<span className="sr-only"> {t('Entry.external')}</span>
				</a>
			);
		},
		pre: (rest: ComponentProps<'pre'> & { node?: Element }) => {
			const { code, lang } = codeOf(rest.node);
			const props = withoutNode(rest);
			return (
				<CodeBlock code={code} lang={lang} labels={{ copy: t('Markdown.copyCode'), copied: t('Markdown.copied') }}>
					<pre {...props} />
				</CodeBlock>
			);
		},
		table: (rest: ComponentProps<'table'> & { node?: Element }) => (
			<div className="overflow-x-auto" role="region" aria-label={t('Entry.table')} tabIndex={0}>
				<table {...withoutNode(rest)} />
			</div>
		),
		// ![[file]] embeds, made by src/markdown/obsidian.ts
		'cms-media': ({ mediaKey, vaultName, alt, inline, html, className, style, width, height }: { mediaKey?: string; vaultName?: string; alt?: string; inline?: boolean; html?: boolean; className?: string; style?: CSSProperties; width?: string | number; height?: string | number }) => {
			if (!html) return <CmsMedia row={mediaKey ? media.get(mediaKey) : undefined} alt={alt} inline={!!inline} />;
			// an <img> of the note's HTML (src/markdown/html.ts): its own class, style and size
			const image = { className, style, width: Number(width) || undefined, height: Number(height) || undefined };
			if (vaultName) return <NamedMedia name={vaultName} alt={alt} html={image} />;
			return <CmsMedia row={mediaKey ? media.get(mediaKey) : undefined} alt={alt} html={image} />;
		},
	} as unknown as Partial<Components>;
	return <div className="prose">{toJsxRuntime(tree, { Fragment, jsx, jsxs, components, passNode: true })}</div>;
}
