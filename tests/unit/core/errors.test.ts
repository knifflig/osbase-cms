import { describe, expect, it } from 'vitest';
import { ClipboardError, WebsiteBuildError } from '../../../src/core/errors';

const context = { url: 'https://github.com/me/site/releases/download/1.1.0/website-1.1.0.zip', version: '1.1.0', repo: 'me/site' };
const SETTING = 'Settings → osBase CMS → Publishing → Use custom app';

describe('WebsiteBuildError', () => {
	it('points a failed download to Use custom app, and says off uses the delivered app', () => {
		const e = new WebsiteBuildError('download', context);
		expect(e.code).toBe('website-download');
		expect(e.userMessage).toContain(SETTING);
		expect(e.userMessage).toContain('off uses the app osBase CMS delivers');
		expect(e.userMessage).not.toContain('release repository');
	});

	it('points a checksum mismatch to Use custom app, and says off uses the delivered app', () => {
		const e = new WebsiteBuildError('checksum', context);
		expect(e.code).toBe('website-checksum');
		expect(e.userMessage).toContain(SETTING);
		expect(e.userMessage).toContain('off uses the app osBase CMS delivers');
		expect(e.userMessage).not.toContain('release repository');
	});
});

describe('WebsiteBuildError: what is wrong with the zip', () => {
	const fix = `Ask the app's maker for a fixed release, or turn off ${SETTING} to use the app osBase CMS delivers.`;
	it.each([
		['not-zip', `The release's website-1.1.0.zip from me/site is not a zip file. ${fix}`],
		['no-index', `The release's website-1.1.0.zip from me/site has no index.html at its top level. ${fix}`],
		['bad-entry', `The release's website-1.1.0.zip from me/site holds a file with an unsafe name (outside its folder), so it was not used. ${fix}`],
		['too-large', `The release's website-1.1.0.zip from me/site is larger than 100 MB, downloaded or unpacked, so it was not used. ${fix}`],
	] as const)('%s says so, with its own code', (op, text) => {
		const e = new WebsiteBuildError(op, context);
		expect(e.code).toBe(`website-${op}`);
		expect(e.userMessage).toBe(text);
		expect(e.userMessage).not.toContain('writable');
	});
	it('the plugin folder is named only for a failed write', () => {
		expect(new WebsiteBuildError('unpack', context).userMessage).toBe('Could not unpack the website for version 1.1.0. Check that the plugin folder is writable, then try again.');
	});
});

describe('ClipboardError', () => {
	it('says how to copy by hand', () => {
		const e = new ClipboardError('address', new Error('denied'));
		expect(e.code).toBe('clipboard');
		expect(e.userMessage).toBe('Could not copy the address. Select it and copy it with Cmd/Ctrl+C instead.');
		expect(e.context).toEqual({ what: 'address' });
	});
});
