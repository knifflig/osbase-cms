import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// startAnalytics decides, in the browser, whether a provider loads: never with "none", never for a
// visitor with Global Privacy Control (unless the site turns that off), and only after consent when
// consent is required. The adapters and the consent manager are stand-ins here.
const adapterStart = vi.fn();
const onConsent = vi.fn();

beforeEach(() => {
  vi.resetModules();
  adapterStart.mockReset();
  onConsent.mockReset();
  vi.doMock("./plausible", () => ({ start: adapterStart }));
  vi.doMock("./umami", () => ({ start: adapterStart }));
  vi.doMock("@/lib/consent/manager", () => ({ onConsent }));
  vi.stubGlobal("navigator", {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function run(env: Record<string, string>, gpc = false) {
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  vi.stubGlobal("navigator", { globalPrivacyControl: gpc });
  const { startAnalytics } = await import("./start");
  await startAnalytics();
}

describe("startAnalytics", () => {
  it("does nothing without a provider", async () => {
    await run({});
    expect(adapterStart).not.toHaveBeenCalled();
    expect(onConsent).not.toHaveBeenCalled();
  });

  it("waits for consent by default", async () => {
    await run({ NEXT_PUBLIC_ANALYTICS_PROVIDER: "plausible", NEXT_PUBLIC_ANALYTICS_SITE_ID: "example.org" });
    expect(adapterStart).not.toHaveBeenCalled();
    expect(onConsent).toHaveBeenCalledWith("analytics", expect.any(Function));
    await onConsent.mock.calls[0][1]();
    expect(adapterStart).toHaveBeenCalledWith(expect.objectContaining({ siteId: "example.org" }));
  });

  it("loads at once when the site does not require consent", async () => {
    await run({ NEXT_PUBLIC_ANALYTICS_PROVIDER: "umami", NEXT_PUBLIC_ANALYTICS_CONSENT: "not-required" });
    expect(onConsent).not.toHaveBeenCalled();
    expect(adapterStart).toHaveBeenCalledOnce();
  });

  it("treats Global Privacy Control as a refusal, unless the site opts out", async () => {
    await run(
      { NEXT_PUBLIC_ANALYTICS_PROVIDER: "umami", NEXT_PUBLIC_ANALYTICS_CONSENT: "not-required" },
      true,
    );
    expect(adapterStart).not.toHaveBeenCalled();
    vi.resetModules();
    await run(
      {
        NEXT_PUBLIC_ANALYTICS_PROVIDER: "umami",
        NEXT_PUBLIC_ANALYTICS_CONSENT: "not-required",
        NEXT_PUBLIC_ANALYTICS_RESPECT_GPC: "false",
      },
      true,
    );
    expect(adapterStart).toHaveBeenCalledOnce();
  });
});

describe("consentManaged", () => {
  it("is on only for a provider that needs consent", async () => {
    vi.stubEnv("NEXT_PUBLIC_ANALYTICS_PROVIDER", "plausible");
    expect((await import("./config")).consentManaged).toBe(true);
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_ANALYTICS_CONSENT", "not-required");
    expect((await import("./config")).consentManaged).toBe(false);
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_ANALYTICS_PROVIDER", "none");
    vi.stubEnv("NEXT_PUBLIC_ANALYTICS_CONSENT", "required");
    expect((await import("./config")).consentManaged).toBe(false);
  });
});
