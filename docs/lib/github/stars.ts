// The template's own repository. The footer's template link (flag `template-link`) points here on every
// site built from the template, on purpose: it credits the template, not the site.
export const TEMPLATE_REPO = "knifflig/obase-cms-starter";
export const TEMPLATE_URL = `https://github.com/${TEMPLATE_REPO}`;

/**
 * The repository's star count from GitHub's REST API, read on the server (the visitor's browser makes no
 * request). Unauthenticated, with a short timeout; null on any failure, and the footer then shows no count.
 */
export async function fetchStars(
  repo: string = TEMPLATE_REPO,
  fetchFn: typeof fetch = fetch,
  timeoutMs = 3000,
): Promise<number | null> {
  try {
    const res = await fetchFn(`https://api.github.com/repos/${repo}`, {
      headers: { accept: "application/vnd.github+json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const count = ((await res.json()) as { stargazers_count?: unknown }).stargazers_count;
    return typeof count === "number" && Number.isFinite(count) && count >= 0 ? count : null;
  } catch {
    return null;
  }
}
