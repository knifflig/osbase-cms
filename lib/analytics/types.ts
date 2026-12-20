import type { analytics } from "./config";

/** A provider adapter: starts tracking in the browser. Called at most once, after consent if required. */
export type AnalyticsAdapter = (settings: typeof analytics) => void | Promise<void>;
