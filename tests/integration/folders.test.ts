/** filesIn: the files below the CMS folders, found by walking them, never the whole vault. */
import { expect, test } from 'vitest';
import { filesIn } from '../../src/adapters/folders';
import { cmsRoots } from '../../src/core/location/folders';
import { DEFAULT_SETTINGS } from '../../src/core/settings/defaults';
import { MockApp } from '../mocks/obsidian';

test('walks only the given folders, nested ones included, each file once; a missing folder is skipped', async () => {
	const app = new MockApp();
	await app.note('pages/About.md', {});
	await app.note('pages/Guide/Install.md', {});
	await app.note('pages/_attachments/a.png', undefined);
	await app.note('content/posts/Hello.md', {});
	await app.note('Private/Diary.md', {});
	const paths = (roots: string[], ext?: string) => filesIn(app as never, roots, ext).map((f) => f.path).sort();
	expect(paths(['pages', 'pages/Guide', 'nowhere'])).toEqual(['pages/About.md', 'pages/Guide/Install.md', 'pages/_attachments/a.png']);
	expect(paths(['pages'], 'md')).toEqual(['pages/About.md', 'pages/Guide/Install.md']);
	expect(paths(cmsRoots(DEFAULT_SETTINGS), 'md')).not.toContain('Private/Diary.md');
	// a folder at the vault root walks the root
	expect(paths([''], 'md')).toContain('Private/Diary.md');
});
