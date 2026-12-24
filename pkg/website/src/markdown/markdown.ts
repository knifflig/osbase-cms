// The markdown chunk: what the entry view loads (src/views/entry.tsx starts it with the view, in parallel
// with the page's data). One module, so the build keeps it one chunk with its own budget (.size-limit.js),
// with its own stylesheet (prose.css).
import './prose.css';
export { MarkdownBody } from './body';
export { hasH1, headingsOf, type Heading } from './headings';
export { hasHtml, parse, type MarkdownLabels } from './pipeline';

// HTML in notes: its own chunk (an HTML parser and the sanitizer), loaded once, only for a body with HTML
let html: Promise<typeof import('./html')> | undefined;
export const loadHtml = (): Promise<typeof import('./html')> => (html ??= import('./html'));
