// The views of the resolved kinds, one chunk: the entry view (the most common first page) loads with the
// app anyway (src/views/registry.ts), and the listing and not-found views are small, so they ride along
// instead of costing the first page a loader each.
import { signPagesEarly } from '@/media/signer';

// from now on, the files of each page opened are signed as soon as its answer is in
signPagesEarly();

export { default as entry } from './entry';
export { default as listing } from './listing';
export { default as notFound } from './not-found';
export { SiteLogo } from '@/components/site/site-logo';
export { SiteFavicon } from '@/components/site/site-favicon';
export { ThemeFonts } from '@/components/site/theme-fonts';
// for the background warm-up (src/app/warm-up.ts)
export { warmPage } from './warm';
export { paths, quiet } from './data';
