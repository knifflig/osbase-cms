import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Cover } from './cover';

const classes = (html: string) => /class="([^"]*)"/.exec(html)?.[1].split(' ') ?? [];

describe('Cover', () => {
	it('rounds its corners, unless the caller rounds them itself (an author’s round picture)', () => {
		expect(classes(renderToStaticMarkup(<Cover row={undefined} alt="" />))).toEqual(expect.arrayContaining(['rounded-lg', 'aspect-[3/2]']));
		const round = classes(renderToStaticMarkup(<Cover row={undefined} alt="" className="aspect-square size-14 rounded-full" />));
		expect(round).toContain('rounded-full');
		expect(round).not.toContain('rounded-lg');
	});
});
