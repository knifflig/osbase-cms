// Types of scripts/check-bundle.mjs (for its test and .size-limit.js).
type Manifest = Record<string, { file: string; isEntry?: boolean; imports?: string[]; css?: string[] }>;
export const LIBRARY: string[];
export function importsOf(text: string): string[];
export function usedLibrary(root: string): { all: string[]; used: Set<string>; appFiles: string[] };
export function firstPage(manifest: Manifest): string[];
export function classTokens(text: string): Set<string>;
export function cssEscape(token: string): string;
export function cssHasClass(css: string, token: string): boolean;
export function checkBundle(root: string, outDir?: string): { problems: string[]; used: string[]; unused: number; chunks: number };
export const ALLOWED_HOSTS: string[];
export const ALLOWED_URLS: string[];
export const STORAGE_WRITERS: string[];
export function scanSource(text: string, fileName?: string): { strings: string[]; writesStorage: boolean };
export function hostsIn(strings: string[]): string[];
export function wordsOf(text: string): Set<string>;
export function tailwindInput(root: string, fallback: string[]): string[];
