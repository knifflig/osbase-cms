import { describe, expect, it } from 'vitest';
import { API_2, API_3 } from '@/cms/naming';
import { ConfigError, parseConfig } from './config';

describe('parseConfig', () => {
	it('takes the contract config plus the router mode, without a trailing slash on the URL, with the API\'s names', () => {
		expect(parseConfig({ supabaseUrl: 'https://cms.example/', key: 'k', vaultId: 'v', router: 'hash', preview: true }, API_3)).toEqual({
			supabaseUrl: 'https://cms.example',
			key: 'k',
			vaultId: 'v',
			router: 'hash',
			preview: true,
			naming: API_3,
		});
	});
	it('takes the plugin\'s version, which must be a string', () => {
		expect(parseConfig({ supabaseUrl: 'https://cms.example', key: 'k', vaultId: 'v', pluginVersion: '1.1.1' }, API_2).pluginVersion).toBe('1.1.1');
		expect(() => parseConfig({ supabaseUrl: 'https://cms.example', key: 'k', vaultId: 'v', pluginVersion: 2 }, API_2)).toThrow('check pluginVersion');
	});
	it('needs vaultId: `site` is no longer read', () => {
		expect(() => parseConfig({ supabaseUrl: 'https://cms.example', key: 'k', site: 'v' }, API_2)).toThrow(new ConfigError('config.json is not valid: check vaultId'));
	});
	it('names the fields that are wrong, never their values', () => {
		expect(() => parseConfig({ supabaseUrl: 'https://cms.example', key: 1 }, API_2)).toThrow(new ConfigError('config.json is not valid: check key, vaultId'));
		expect(() => parseConfig({ supabaseUrl: 'not a url', key: 'secret-ish', vaultId: 'v' }, API_2)).toThrow('supabaseUrl is not a URL');
		expect(() => parseConfig(null, API_2)).toThrow(ConfigError);
	});
});
