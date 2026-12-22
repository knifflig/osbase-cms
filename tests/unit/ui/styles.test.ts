/** The plugin's own styles.css, where a rule guards Obsidian's workspace. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const CSS = readFileSync(new URL('../../../styles.css', import.meta.url), 'utf8');

/** The declarations of the rule with exactly this selector. */
function rule(selector: string): string {
	const at = CSS.search(new RegExp(`(^|\\n)${selector.replace(/[.]/g, '\\.')}\\s*\\{`));
	if (at < 0) throw new Error(`no rule ${selector}`);
	return CSS.slice(CSS.indexOf('{', at) + 1, CSS.indexOf('}', at));
}

describe('styles.css', () => {
	it("contains the status page's host, so the theme's custom CSS (a fixed-position rule) can't cover the workspace", () => {
		expect(rule('.osbase-cms-website-status')).toMatch(/\bcontain:\s*(strict|paint|content)\b/);
	});
});
