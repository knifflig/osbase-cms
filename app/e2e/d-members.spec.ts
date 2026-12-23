// Members-only pages: anonymously the sign-in view (and nothing stored), after signing in the page, with
// the session stored. Needs a member of the dev stack: E2E_MEMBER_EMAIL and E2E_MEMBER_PASSWORD.
import { expect, test } from '@playwright/test';

const MEMBERS = '/en/journal/croissants';
const email = process.env.E2E_MEMBER_EMAIL;
const password = process.env.E2E_MEMBER_PASSWORD;

const stored = (page: import('@playwright/test').Page) => page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length, cookie: document.cookie }));

test('a members-only page asks an anonymous visitor to sign in, and stores nothing', async ({ page, context }) => {
	await page.goto(MEMBERS);
	await expect(page.locator('[data-view="login-required"]')).toBeVisible();
	await expect(page.locator('[data-auth-form="password"] input[type="email"]')).toBeVisible();
	await expect(page.locator('head meta[name="robots"]')).toHaveAttribute('content', 'noindex');
	await expect(page.locator('[data-auth="signed-out"]')).toBeVisible();
	expect(await stored(page)).toEqual({ local: 0, session: 0, cookie: '' });
	expect(await context.cookies()).toEqual([]);
});

test('after signing in, the members-only page shows its content', async ({ page }) => {
	test.skip(!email || !password, 'set E2E_MEMBER_EMAIL and E2E_MEMBER_PASSWORD (a member of the dev stack)');
	await page.goto(MEMBERS);
	const form = page.locator('[data-view="login-required"] [data-auth-form="password"]');
	await form.locator('input[type="email"]').fill(email ?? '');
	await form.locator('input[type="password"]').fill(password ?? '');
	await form.locator('button[type="submit"]').click();
	await expect(page.locator('[data-view="entry"]')).toBeVisible();
	await expect(page.locator('[data-auth="signed-in"]')).toBeVisible();
	expect((await stored(page)).local).toBeGreaterThan(0);
	// a reload reuses the stored token for the boot script's first requests
	await page.reload();
	await expect(page.locator('[data-view="entry"]')).toBeVisible();
	// signing out shows the sign-in view again
	await page.locator('[data-auth="signed-in"]').click();
	await page.getByRole('dialog').getByRole('button', { name: /sign out/i }).click();
	await expect(page.locator('[data-view="login-required"]')).toBeVisible();
});
