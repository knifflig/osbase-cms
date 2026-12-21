// index.html sends no Referer: an address can hold a share token or a sign-in code, and nothing the site
// talks to needs it (Supabase checks Origin; sign-in passes redirectTo itself).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('index.html', () => {
	it('sets the referrer policy before any request, and never noindex', () => {
		const html = readFileSync(join(process.cwd(), 'index.html'), 'utf8');
		const head = html.slice(0, html.indexOf('<!--cms:boot-->'));
		expect(head).toContain('<meta name="referrer" content="no-referrer" />');
		expect(html).not.toContain('noindex');
	});
});
