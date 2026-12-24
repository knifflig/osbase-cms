import { describe, expect, it } from 'vitest';
import { element } from './dom';

describe('element', () => {
	it('makes an element of the given document, with its properties', () => {
		const doc = document.implementation.createHTMLDocument('');
		const link = element(doc, 'link', { rel: 'icon', href: 'https://x.example/i.png' });
		expect(link.ownerDocument).toBe(doc);
		expect(link.tagName).toBe('LINK');
		expect(link.getAttribute('rel')).toBe('icon');
		expect(link.href).toBe('https://x.example/i.png');
		expect(element(doc, 'meta').attributes).toHaveLength(0);
	});
});
