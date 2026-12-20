import { describe, expect, it, vi } from "vitest";
import { fetchStars } from "./stars";

const answer = (status: number, body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe("fetchStars", () => {
  it("reads stargazers_count from the repository", async () => {
    const f = answer(200, { stargazers_count: 1234 });
    expect(await fetchStars("o/r", f)).toBe(1234);
    expect(f).toHaveBeenCalledWith("https://api.github.com/repos/o/r", expect.anything());
  });

  it("gives null for an error status, bad JSON or a missing count", async () => {
    expect(await fetchStars("o/r", answer(403, { message: "rate limited" }))).toBeNull();
    expect(await fetchStars("o/r", answer(200, { stargazers_count: "many" }))).toBeNull();
    const bad = vi.fn(async () => new Response("<html>", { status: 200 })) as unknown as typeof fetch;
    expect(await fetchStars("o/r", bad)).toBeNull();
  });

  it("gives null when GitHub does not answer in time", async () => {
    const hang = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_, reject) =>
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason)),
        ),
    ) as unknown as typeof fetch;
    expect(await fetchStars("o/r", hang, 10)).toBeNull();
  });
});
