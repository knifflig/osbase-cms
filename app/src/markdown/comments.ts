// Obsidian comments (%%…%%) out of a note's markdown, before it is parsed: a comment may span emphasis,
// links, lines and paragraphs, which a pass over the parsed tree cannot see whole. Own code (the
// Obsidian parser upstream is not used, src/markdown/obsidian.ts says why). As Obsidian does: %% inside
// a fenced code block or an inline code span is text; a comment without its closing %% runs to the end
// of the note. A removed comment leaves its line breaks, so the paragraphs around it stay apart.

const FENCE = /^ {0,3}(`{3,}|~{3,})/;

/** The markdown without its %%comments%%. */
export function stripComments(markdown: string): string {
	if (!markdown.includes('%%')) return markdown;
	const lines = markdown.split('\n');
	const out: string[] = [];
	let fence: string | null = null;
	let inComment = false;
	for (const line of lines) {
		if (!inComment) {
			const marker = FENCE.exec(line)?.[1];
			if (fence) {
				if (marker && marker[0] === fence[0] && marker.length >= fence.length && !line.slice(line.indexOf(marker) + marker.length).trim()) fence = null;
				out.push(line);
				continue;
			}
			if (marker) {
				fence = marker;
				out.push(line);
				continue;
			}
		}
		let kept = '';
		let i = 0;
		while (i < line.length) {
			if (inComment) {
				const end = line.indexOf('%%', i);
				// the comment goes on in the next line
				if (end === -1) break;
				inComment = false;
				i = end + 2;
				continue;
			}
			const tick = line.indexOf('`', i);
			const open = line.indexOf('%%', i);
			if (open === -1) {
				kept += line.slice(i);
				break;
			}
			if (tick !== -1 && tick < open) {
				// an inline code span: its run of backticks to the next run of the same length
				const run = /^`+/.exec(line.slice(tick))?.[0] ?? '`';
				const close = line.indexOf(run, tick + run.length);
				const end = close === -1 ? tick + run.length : close + run.length;
				kept += line.slice(i, end);
				i = end;
				continue;
			}
			kept += line.slice(i, open);
			inComment = true;
			i = open + 2;
		}
		out.push(kept);
	}
	return out.join('\n');
}
