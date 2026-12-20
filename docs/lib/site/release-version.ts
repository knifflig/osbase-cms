import "server-only";
import { execFileSync } from "node:child_process";

const RELEASE = /^v?(\d+)\.(\d+)\.(\d+)$/;

/** The highest release among git tags ("1.0.1" or "v1.0.1"), as "v1.0.1"; null when none is one. */
export function latestRelease(tags: readonly string[]): string | null {
  const releases = tags
    .map((tag) => RELEASE.exec(tag.trim()))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => [Number(m[1]), Number(m[2]), Number(m[3])] as const)
    .sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2]);
  return releases[0] ? `v${releases[0].join(".")}` : null;
}

/**
 * The plugin's latest release for the footer, read at build from the tags of the repository this site
 * lives in (docs/ is a subtree of osbase-cms). Null without git or tags, for example in a shallow clone
 * that did not fetch them.
 */
export function releaseVersion(cwd = process.cwd()): string | null {
  try {
    const out = execFileSync("git", ["tag", "--list"], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return latestRelease(out.split("\n"));
  } catch {
    return null;
  }
}
