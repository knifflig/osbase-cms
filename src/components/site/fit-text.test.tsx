import { renderToStaticMarkup } from 'react-dom/server';
import { IntlProvider } from 'use-intl';
import { describe, expect, it } from 'vitest';
import en from '@/messages/en.json';
import { FitTitle } from './fit-text';
import { useStatusBadge } from './status-badge';

function Title({ draft }: { draft: boolean }) {
	return <FitTitle text="Sourdough" badge={useStatusBadge({ published: !draft, draft, date: null, expires: null })} />;
}

function heading(draft: boolean) {
	const box = document.createElement('div');
	box.innerHTML = renderToStaticMarkup(
		<IntlProvider locale="en" messages={en}>
			<Title draft={draft} />
		</IntlProvider>,
	);
	return box.querySelector('h1') as HTMLHeadingElement;
}

describe('a title with a status badge', () => {
	it('reads the badge after a separator, as one name', () => {
		const h1 = heading(true);
		// an h1's accessible name is its text, the visually hidden separator included
		expect(h1.textContent).toBe('Sourdough, Draft');
		expect(h1.querySelector('.sr-only')?.textContent).toBe(', ');
	});
	it('counts the badge into the title’s length', () => {
		expect(heading(true).style.getPropertyValue('--chars')).toBe(String('Sourdough'.length + 'Draft'.length));
		expect(heading(false).style.getPropertyValue('--chars')).toBe(String('Sourdough'.length));
		expect(heading(false).textContent).toBe('Sourdough');
	});
});
