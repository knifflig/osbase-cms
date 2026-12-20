// Decides flags from environment variables, so the starter needs no flag provider: the flag with key
// "template-link" reads FLAG_TEMPLATE_LINK. A provider (Vercel, Edge Config, LaunchDarkly, ...) replaces this
// with its own adapter in flags.ts; nothing else changes.

export function envName(key: string): string {
  return `FLAG_${key.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`;
}

/** A boolean flag: "1", "true", "on", "yes" are true; "0", "false", "off", "no" false; anything else the default. */
export function envBoolean(
  key: string,
  env: Record<string, string | undefined> = process.env,
): boolean | undefined {
  const raw = env[envName(key)]?.trim().toLowerCase();
  if (raw === undefined || raw === "") return undefined;
  if (["1", "true", "on", "yes"].includes(raw)) return true;
  if (["0", "false", "off", "no"].includes(raw)) return false;
  return undefined;
}

/** A flag with fixed variants: the variable's value if it is one of them, else the default. */
export function envVariant<T extends string>(
  key: string,
  variants: readonly T[],
  env: Record<string, string | undefined> = process.env,
): T | undefined {
  const raw = env[envName(key)]?.trim();
  return variants.find((variant) => variant === raw);
}
