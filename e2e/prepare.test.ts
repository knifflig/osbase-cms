// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { prepare } from './prepare.mjs';

let root = '';
afterEach(() => {
	rmSync(root, { recursive: true, force: true });
	vi.unstubAllEnvs();
	vi.resetModules();
});

describe('the e2e build copies', () => {
	it('writes the test config into dist-e2e and leaves dist as the build left it', () => {
		root = mkdtempSync(join(tmpdir(), 'e2e-'));
		mkdirSync(join(root, 'dist'));
		writeFileSync(join(root, 'dist', 'index.html'), '<head><base href="/" /></head>');
		writeFileSync(join(root, 'dist', 'config.json'), '{"site":"built"}');
		expect(prepare(root, { E2E_SUPABASE_URL: 'https://cms.example/', E2E_SUPABASE_KEY: 'k', E2E_CMS_VAULT_ID: 'test' })).toBe('test');
		expect(readFileSync(join(root, 'dist', 'config.json'), 'utf8')).toBe('{"site":"built"}');
		expect(JSON.parse(readFileSync(join(root, 'dist-e2e', 'root', 'config.json'), 'utf8'))).toEqual({ supabaseUrl: 'https://cms.example', key: 'k', vaultId: 'test' });
		expect(readFileSync(join(root, 'dist-e2e', 'sub', 'index.html'), 'utf8')).toContain('<base href="/sub/path/" />');
		expect(readFileSync(join(root, 'dist-e2e', 'root', 'index.html'), 'utf8')).toContain('<base href="/" />');
	});

	it('serves the copies on ports from E2E_PORT and never reuses a server already there', async () => {
		vi.stubEnv('E2E_PORT', '5301');
		const { default: config } = await import('../playwright.config');
		const servers = [config.webServer].flat();
		expect(servers.map((s) => s?.reuseExistingServer)).toEqual([false, false]);
		expect(servers.map((s) => s?.url)).toEqual(['http://localhost:5301/', 'http://localhost:5302/sub/path/']);
		expect(servers.every((s) => s?.command.includes('dist-e2e/'))).toBe(true);
	});
});
