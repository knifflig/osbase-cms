import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Unit tests sit next to the code they test (*.test.ts); Playwright's end-to-end tests are in e2e/.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
      // server-only throws outside React Server Components; tests run server code directly
      "server-only": fileURLToPath(new URL("node_modules/server-only/empty.js", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    // unit tests never read a live CMS: env.ts then needs no Supabase settings
    env: { CMS_SOURCE: "fixture" },
    include: ["**/*.test.ts", "**/*.test.tsx"],
    exclude: ["node_modules/**", "e2e/**", ".next/**", "out/**"],
    // processed by Vitest, so tests can mock what it imports (next/headers)
    server: { deps: { inline: ["flags", "next-intl"] } },
  },
});
