// The markdown chunk: what the entry view loads (src/views/entry.tsx starts it with the view, in parallel
// with the page's data). One module, so the build keeps it one chunk with its own budget (.size-limit.js).
export { MarkdownBody } from './body';
export { headingsOf, type Heading } from './headings';
export { parse, type MarkdownLabels } from './pipeline';
