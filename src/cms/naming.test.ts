import { describe, expect, it } from 'vitest';
import { API_2, API_3, namingOf, vaultArg, vaultFilter, vaultQuery } from './naming';

describe('the names of the vault id by API version', () => {
	it('API 2.x names it site, 3.x vault_id', () => {
		expect(namingOf('2.5')).toBe(API_2);
		expect(namingOf('2.2')).toBe(API_2);
		expect(namingOf('3.0')).toBe(API_3);
		expect(namingOf('3.12')).toBe(API_3);
	});
	it('takes API 2 names for anything else (the shell then reports what is wrong)', () => {
		for (const v of [null, undefined, '', '30.0', '4.0', { code: 'PGRST202' }]) expect(namingOf(v)).toBe(API_2);
	});
	it('builds the rpc argument, the view filter and the XML query from them, URL-encoded', () => {
		expect(vaultArg({ vaultId: 'a b', naming: API_2 })).toEqual({ p_site: 'a b' });
		expect(vaultArg({ vaultId: 'a b', naming: API_3 })).toEqual({ p_vault_id: 'a b' });
		expect(vaultFilter({ vaultId: 'a&b', naming: API_2 })).toBe('site=eq.a%26b');
		expect(vaultFilter({ vaultId: 'a&b', naming: API_3 })).toBe('vault_id=eq.a%26b');
		expect(vaultQuery({ vaultId: '758ee6a051e2', naming: API_2 })).toBe('site=758ee6a051e2');
		expect(vaultQuery({ vaultId: '758ee6a051e2', naming: API_3 })).toBe('vault_id=758ee6a051e2');
	});
});
