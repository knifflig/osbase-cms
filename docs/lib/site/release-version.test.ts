import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { latestRelease, releaseVersion } from "./release-version";

describe("latestRelease", () => {
  it("picks the highest release tag by number", () => {
    expect(latestRelease(["1.0.0", "1.0.1", "0.9.12"])).toBe("v1.0.1");
    expect(latestRelease(["v1.2.0", "1.10.0", ""])).toBe("v1.10.0");
  });
  it("ignores tags that are not releases", () => {
    expect(latestRelease(["nightly", "1.0.0-beta.1", "2.0"])).toBeNull();
    expect(latestRelease([])).toBeNull();
  });
});

describe("releaseVersion", () => {
  it("is null outside a git repository", () => {
    expect(releaseVersion(mkdtempSync(join(tmpdir(), "no-git-")))).toBeNull();
  });
});
