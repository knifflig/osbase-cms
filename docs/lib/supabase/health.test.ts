import { describe as group, expect, it, vi } from "vitest";
import { checkConnection, describe } from "./health";

const config = { url: "https://api.example.test", key: "sb_publishable_test" };
const respond = (status: number, body: unknown = {}) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status }));

group("checkConnection", () => {
  it("is not configured without a URL and key", async () => {
    expect(await checkConnection(null)).toEqual({ state: "not-configured" });
  });

  it("asks the Auth health endpoint with the key as apikey", async () => {
    const fetchImpl = respond(200, { version: "v2.197.0", name: "GoTrue" });
    const status = await checkConnection(config, fetchImpl);
    expect(status).toMatchObject({ state: "ok", host: "api.example.test", authVersion: "v2.197.0" });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [URL, RequestInit];
    expect(String(url)).toBe("https://api.example.test/auth/v1/health");
    expect(init.headers).toEqual({ apikey: "sb_publishable_test" });
  });

  it("reports a rejected key", async () => {
    expect(await checkConnection(config, respond(401))).toMatchObject({
      state: "key-rejected",
      httpStatus: 401,
    });
  });

  it("reports other answers", async () => {
    expect(await checkConnection(config, respond(502))).toMatchObject({
      state: "unexpected",
      httpStatus: 502,
    });
  });

  it("reports a network error", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    expect(await checkConnection(config, fetchImpl)).toMatchObject({
      state: "unreachable",
      error: "fetch failed",
    });
  });

  it("tolerates a health answer without JSON", async () => {
    const fetchImpl = vi.fn(async () => new Response("ok", { status: 200 }));
    expect(await checkConnection(config, fetchImpl)).toMatchObject({ state: "ok", authVersion: null });
  });
});

group("describe", () => {
  it("says what to set when nothing is configured", () => {
    expect(describe({ state: "not-configured" })).toContain("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  });
});
