// The site's logo in the header (cms_site.logo): a URL as it is, or a cms_media key, read and signed
// like every CMS image (src/media). In the views' chunk, so the first page's JavaScript does not carry
// it; the header shows the site's title until it arrives (and beside it, unless the logo is a wordmark).
// A dark scheme's logo (cms_site.logo_dark, API 2.4) takes the logo's place in the dark scheme, the
// system's or the one the theme toggle pins: both are rendered and the dark: variant (src/design.css)
// shows one, so a switch never waits for a request.
import type { Shell } from '@/cms/contract';
import { useMediaUrl } from '@/media/signer';
import { mediaFor, useQuery } from '@/views/data';

type Site = Shell['sites'][number];

const isUrl = (value: string) => /^https?:\/\//.test(value);
/** A storage key looks like a path with a file extension (an emoji or an icon name does not). */
export const isMediaKey = (value: string) => !isUrl(value) && /\/[^/]+\.[a-z0-9]+$/i.test(value);

export function SiteLogo({ site }: { site: Site }) {
	const wordmark = !!site.logo_wordmark;
	const alt = wordmark ? (site.logo_alt ?? site.logo_name ?? site.title ?? '') : '';
	const dark = site.logo_dark && (isUrl(site.logo_dark) || isMediaKey(site.logo_dark)) ? site.logo_dark : null;
	if (!dark) return <Logo logo={site.logo ?? ''} alt={alt} className="h-7 w-auto" />;
	return (
		<>
			<Logo logo={site.logo ?? ''} alt={alt} className="h-7 w-auto dark:hidden" scheme="light" />
			<Logo logo={dark} alt={alt} className="hidden h-7 w-auto dark:block" scheme="dark" />
		</>
	);
}

function Logo({ logo, alt, className, scheme }: { logo: string; alt: string; className: string; scheme?: 'light' | 'dark' }) {
	if (isUrl(logo)) return <img src={logo} alt={alt} className={className} data-scheme={scheme} />;
	if (!isMediaKey(logo)) return null;
	return <MediaLogo logo={logo} alt={alt} className={className} scheme={scheme} />;
}

function MediaLogo({ logo, alt, className, scheme }: { logo: string; alt: string; className: string; scheme?: 'light' | 'dark' }) {
	const row = useQuery(() => mediaFor([logo])).get(logo);
	// an SVG logo comes as a data: URL: Storage serves SVG as text/plain (src/media/sign.ts)
	const url = useMediaUrl(row);
	if (!url) return null;
	return <img src={url} alt={alt} {...(row?.width && row.height ? { width: row.width, height: row.height } : {})} className={className} data-scheme={scheme} />;
}
