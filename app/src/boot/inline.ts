// The inline boot script of index.html (compiled and inlined by vite/boot-inline.ts): starts the first
// two CMS requests before the app's bundle has loaded and keeps them on window.__cms.
import { start } from './launch';

window.__cms = start(window);
