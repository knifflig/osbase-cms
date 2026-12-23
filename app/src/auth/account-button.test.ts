// Where focus goes once the account dialog closes.
import { afterEach, describe, expect, it } from 'vitest';
import { returnFocusTarget } from './account-button';

afterEach(() => {
	document.body.innerHTML = '';
});

describe('returnFocusTarget', () => {
	it('is the button that opened the dialog while it is there, else the header\'s menu button (the sheet took it along)', () => {
		document.body.innerHTML = '<header><button data-menu-trigger>Menu</button></header><div id="sheet"><button id="b">Sign in</button></div>';
		const opener = document.getElementById('b');
		expect(returnFocusTarget(opener)).toBe(opener);
		document.getElementById('sheet')?.remove();
		expect(returnFocusTarget(opener)).toBe(document.querySelector('[data-menu-trigger]'));
	});
	it('is none when the dialog opened by itself', () => {
		document.body.innerHTML = '<button data-menu-trigger>Menu</button>';
		expect(returnFocusTarget(null)).toBeNull();
	});
});
