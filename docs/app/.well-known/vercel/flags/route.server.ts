import { createFlagsDiscoveryEndpoint, getProviderData } from "flags/next";
import * as flags from "@/flags";

// Flags Explorer discovery (Flags SDK docs), server mode only (.server.ts, see next.config.ts). The SDK
// checks the request's bearer token against FLAGS_SECRET.
export const GET = createFlagsDiscoveryEndpoint(async () => getProviderData(flags));
