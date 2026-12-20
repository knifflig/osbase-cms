// Runs in the browser before the app hydrates (Next.js instrumentation-client). Analytics is off by
// default: with NEXT_PUBLIC_ANALYTICS_PROVIDER unset or "none" this condition is false at build time
// and the import below is dropped from the bundle.
if (process.env.NEXT_PUBLIC_ANALYTICS_PROVIDER && process.env.NEXT_PUBLIC_ANALYTICS_PROVIDER !== "none") {
  void import("./lib/analytics/start").then((m) => m.startAnalytics());
}
