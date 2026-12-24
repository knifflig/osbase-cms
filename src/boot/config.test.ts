import { describe, expect, it } from 'vitest';
import { ConfigError, parseConfig } from './config';

describe('parseConfig', () => {
	it('takes the contract config plus the router mode, without a trailing slash on the URL', () => {
		expect(parseConfig({ supabaseUrl: 'https://cms.example/', key: 'k', site: 's', router: 'hash', preview: true })).toEqual({
			supabaseUrl: 'https://cms.example',
			key: 'k',
			site: 's',
			router: 'hash',
			preview: true,
		});
	});
	it('takes the plugin\'s version, which must be a string', () => {
		expect(parseConfig({ supabaseUrl: 'https://cms.example', key: 'k', site: 's', pluginVersion: '1.1.1' }).pluginVersion).toBe('1.1.1');
		expect(() => parseConfig({ supabaseUrl: 'https://cms.example', key: 'k', site: 's', pluginVersion: 2 })).toThrow('check pluginVersion');
	});
	it('names the fields that are wrong, never their values', () => {
		expect(() => parseConfig({ supabaseUrl: 'https://cms.example', key: 1 })).toThrow(new ConfigError('config.json is not valid: check key, site'));
		expect(() => parseConfig({ supabaseUrl: 'not a url', key: 'secret-ish', site: 's' })).toThrow('supabaseUrl is not a URL');
		expect(() => parseConfig(null)).toThrow(ConfigError);
	});
});
