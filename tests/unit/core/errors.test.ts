import { describe, expect, it } from 'vitest';
import { WebsiteBuildError } from '../../../src/core/errors';

const context = { url: 'https://github.com/me/site/releases/download/1.1.0/website-1.1.0.zip', version: '1.1.0', repo: 'me/site' };
const SETTING = 'Settings → osBase CMS → Website → Preview in Obsidian → Use custom app';

describe('WebsiteBuildError', () => {
	it('points a failed download to Use custom app, and says an empty field uses the delivered app', () => {
		const e = new WebsiteBuildError('download', context);
		expect(e.code).toBe('website-download');
		expect(e.userMessage).toContain(SETTING);
		expect(e.userMessage).toContain('empty uses the app osBase CMS delivers');
		expect(e.userMessage).not.toContain('release repository');
	});

	it('points a checksum mismatch to Use custom app, and says an empty field uses the delivered app', () => {
		const e = new WebsiteBuildError('checksum', context);
		expect(e.code).toBe('website-checksum');
		expect(e.userMessage).toContain(SETTING);
		expect(e.userMessage).toContain('empty uses the app osBase CMS delivers');
		expect(e.userMessage).not.toContain('release repository');
	});
});
