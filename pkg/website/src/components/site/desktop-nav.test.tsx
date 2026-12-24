// The desktop menu's keyboard focus group (Base UI's navigation menu): the sign-in button at the Sign in
// item is a member, so the arrow keys move to it and on from it like between the links.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import type { MenuItem, SignInSlot } from '@/cms/menu';
import { DesktopNav } from './desktop-nav';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const link = (label: string): MenuItem => ({ label, href: `/en/${label.toLowerCase()}`, path: `/en/${label.toLowerCase()}`, external: false, children: [] });
const signIn: MenuItem = { kind: 'sign-in', label: '', href: '', path: null, external: false, children: [] };
const slot: SignInSlot = (className, props) => (
	<button type="button" {...props} className={className} data-auth="signed-out">
		Sign in
	</button>
);

afterEach(() => {
	document.body.innerHTML = '';
});

const press = (key: string) => act(async () => void document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })));

describe('DesktopNav', () => {
	it('puts the sign-in button in the arrow keys\' focus group, at its place', async () => {
		const element = document.createElement('div');
		document.body.append(element);
		const root = createRoot(element);
		await act(async () => root.render(<DesktopNav items={[link('About'), signIn, link('Shop')]} path="/en" label="Main" external="external" signIn={slot} />));
		const button = element.querySelector<HTMLButtonElement>('[data-sign-in] button[data-auth]');
		expect(button).not.toBeNull();
		// the item's look reaches the button
		expect(button?.className).toContain('whitespace-nowrap');
		const about = element.querySelector<HTMLAnchorElement>('a[href="/en/about"]');
		await act(async () => about?.focus());
		await press('ArrowRight');
		expect(document.activeElement).toBe(button);
		await press('ArrowRight');
		expect(document.activeElement).toBe(element.querySelector('a[href="/en/shop"]'));
		await press('ArrowLeft');
		expect(document.activeElement).toBe(button);
		act(() => root.unmount());
	});
});
