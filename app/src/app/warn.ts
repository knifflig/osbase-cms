// The app's one way to tell a site owner something: it has no logger, and a warning in the browser's
// console is what a site owner can see. Only this file uses the console (eslint.config.js allows its
// console.warn), so no file needs a comment that turns no-console off, which Obsidian's community
// scanner refuses.

/** Writes "osBase CMS: <message>" to the browser's console as a warning. */
export function warn(message: string): void {
	console.warn(`osBase CMS: ${message}`);
}
