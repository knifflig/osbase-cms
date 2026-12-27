// The website's one door to the network: the browser's fetch (Node's in the export, src/export/publish.ts).
// Obsidian's community scanner asks for Obsidian's requestUrl instead (no-restricted-globals). That
// exists only inside Obsidian; this app runs in any visitor's browser, in the preview's frame and in Node,
// none of which has it. So this is the app's one use of fetch, documented in scanner-exceptions.json, and
// every request goes through `http` (eslint.config.js enforces that).
export type Fetch = typeof fetch;

/** fetch, looked up on each call: a test's stub applies, and it never runs detached from its global. */
export const http: Fetch = (input, init) => fetch(input, init);
