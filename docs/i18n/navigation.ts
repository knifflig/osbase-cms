import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

// Locale-aware Link, redirect and getPathname: use these instead of next/link inside app/[locale].
export const { Link, redirect, permanentRedirect, getPathname, usePathname, useRouter } =
  createNavigation(routing);
