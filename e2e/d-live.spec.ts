// Live updates: the page joins the private topic cms:<vault id> and fetches the page on screen again when a
// change is broadcast. The broadcast comes from the database, which this test cannot reach: run it with
// E2E_LIVE=1 and send, while it waits,
//   select realtime.send(jsonb_build_object('all', true), 'changed', 'cms:<vault id>', true);
import { expect, test } from '@playwright/test';
import { vaultId } from './global-setup';

test('a broadcast makes the open page fetch itself again', async ({ page }) => {
	test.skip(!process.env.E2E_LIVE, 'set E2E_LIVE=1 and send the broadcast while the test waits');
	test.setTimeout(150_000);
	const joined = new Promise<void>((resolve) => {
		page.on('websocket', (ws) => ws.on('framesent', (frame) => String(frame.payload).includes(`realtime:cms:${vaultId}`) && resolve()));
	});
	await page.goto('/en/journal/our-new-wood-fired-oven');
	await expect(page.locator('[data-view="entry"]')).toBeVisible();
	await joined;
	// eslint-disable-next-line no-console -- tells whoever runs it when to send
	console.log(`LIVE: joined cms:${vaultId}, send the broadcast now`);
	const refetch = await page.waitForRequest((r) => r.url().endsWith('/rest/v1/rpc/cms_resolve') && r.postDataJSON()?.p_path === '/en/journal/our-new-wood-fired-oven', { timeout: 120_000 });
	expect(refetch).toBeTruthy();
	await expect(page.locator('[data-view="entry"]')).toBeVisible();
});
