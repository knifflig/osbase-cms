// The website's one way to make an element: the document's createElement, with properties assigned.
// Obsidian's community scanner asks for Obsidian's createEl helpers instead (prefer-create-el). Those
// exist only inside Obsidian (on its patched Node prototype); this app runs in any visitor's browser and
// its export in a happy-dom window in Node, neither of which has them. So this is the app's one call of
// createElement, documented in scanner-exceptions.json, and every element is made here (eslint.config.js
// enforces that).

/** A new `tag` element of `doc`, with `props` assigned to it. */
export function element<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, props?: Partial<HTMLElementTagNameMap[K]>): HTMLElementTagNameMap[K] {
	return Object.assign(doc.createElement(tag), props);
}
