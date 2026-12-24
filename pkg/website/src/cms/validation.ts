// The validation chunk (src/cms/validate.ts), loaded once: boot asks for it first thing, every parse
// awaits the same promise.
let chunk: Promise<typeof import('./validate')> | undefined;

export const validation = (): Promise<typeof import('./validate')> => (chunk ??= import('./validate'));
