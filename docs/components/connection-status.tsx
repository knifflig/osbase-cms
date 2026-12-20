import { getTranslations } from "next-intl/server";
import { checkConnection, type ConnectionStatus as Status } from "@/lib/supabase/health";
import { supabaseConfig } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type T = Awaited<ReturnType<typeof getTranslations<"Connection">>>;

function summary(t: T, status: Status): string {
  switch (status.state) {
    case "not-configured":
      return t("not-configured");
    case "ok":
      return t("ok", { host: status.host, version: status.authVersion ?? t("unknownVersion") });
    case "key-rejected":
    case "unexpected":
      return t(status.state, { host: status.host, status: status.httpStatus });
    case "unreachable":
      return t("unreachable", { host: status.host, error: status.error });
  }
}

// Runs at build time in static mode and per request in server mode (an uncached fetch under Cache
// Components), so the caller wraps it in <Suspense>.
export async function ConnectionStatus({ detailed = false }: { detailed?: boolean }) {
  const t = await getTranslations("Connection");
  const config = supabaseConfig();
  const status = await checkConnection(config);
  const ok = status.state === "ok";

  let client = t("clientNotCreated");
  if (config) {
    try {
      createSupabaseServerClient();
      client = t("clientCreated");
    } catch (error) {
      client = t("clientFailed", { error: error instanceof Error ? error.message : String(error) });
    }
  }

  return (
    <section
      aria-label={t("label")}
      data-state={status.state}
      className={`rounded-lg border p-4 ${ok ? "border-emerald-500" : "border-rose-500"}`}
    >
      <p className="font-medium">{summary(t, status)}</p>
      {detailed && (
        <dl className="mt-3 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
          <dt>{t("siteMode")}</dt>
          <dd>{process.env.SITE_MODE}</dd>
          <dt>{t("state")}</dt>
          <dd>{status.state}</dd>
          <dt>{t("host")}</dt>
          <dd>{"host" in status ? status.host : "–"}</dd>
          <dt>{t("client")}</dt>
          <dd>{client}</dd>
          <dt>{t("checkedAt")}</dt>
          <dd>{"checkedAt" in status ? status.checkedAt : "–"}</dd>
        </dl>
      )}
    </section>
  );
}
