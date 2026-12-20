// The types of `query` for the editor and the tests. Builds replace this module by cache.static.ts or
// cache.server.ts (next.config.ts, turbopack.resolveAlias), because "use cache" exists only in server mode.
export { markdown, query } from "./cache.static";
