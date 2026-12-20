import { afterEach, describe, expect, it, vi } from "vitest";
import { dev, siteBanner, templateLink } from "@/flags";
import { envBoolean, envName, envVariant } from "./env-adapter";
import { getFlag } from "./get";

afterEach(() => vi.unstubAllEnvs());

describe("env adapter", () => {
  it("names the variable after the key", () => {
    expect(envName("template-link")).toBe("FLAG_TEMPLATE_LINK");
    expect(envName("site.banner v2")).toBe("FLAG_SITE_BANNER_V2");
  });

  it("reads booleans and ignores anything else", () => {
    expect(envBoolean("x", { FLAG_X: "on" })).toBe(true);
    expect(envBoolean("x", { FLAG_X: "FALSE" })).toBe(false);
    expect(envBoolean("x", { FLAG_X: "maybe" })).toBeUndefined();
    expect(envBoolean("x", {})).toBeUndefined();
  });

  it("reads only declared variants", () => {
    expect(envVariant("x", ["a", "b"], { FLAG_X: "b" })).toBe("b");
    expect(envVariant("x", ["a", "b"], { FLAG_X: "c" })).toBeUndefined();
  });
});

// static mode: flags are decided without next/headers (there is no request at build time)
describe("getFlag in static mode", () => {
  it("returns the defaults", async () => {
    expect(await getFlag(templateLink, "static")).toBe(true);
    expect(await getFlag(dev, "static")).toBe(false);
    expect(await getFlag(siteBanner, "static")).toBe("off");
  });

  it("follows the environment", async () => {
    vi.stubEnv("FLAG_TEMPLATE_LINK", "false");
    vi.stubEnv("FLAG_DEV", "true");
    vi.stubEnv("FLAG_SITE_BANNER", "warning");
    expect(await getFlag(templateLink, "static")).toBe(false);
    expect(await getFlag(dev, "static")).toBe(true);
    expect(await getFlag(siteBanner, "static")).toBe("warning");
  });
});

// server mode: the SDK's App Router call, which reads the request through next/headers
describe("getFlag in server mode", () => {
  it("calls the flag function", async () => {
    vi.doMock("next/headers", () => ({
      headers: async () => new Headers(),
      cookies: async () => ({ get: () => undefined, getAll: () => [], has: () => false }),
    }));
    vi.stubEnv("FLAG_SITE_BANNER", "info");
    const { siteBanner: banner } = await import("@/flags");
    await expect(getFlag(banner, "server")).resolves.toBe("info");
  });
});
