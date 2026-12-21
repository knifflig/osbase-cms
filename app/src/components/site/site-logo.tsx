// The site's logo in the header (cms_site.logo): a URL as it is, or a cms_media key, read and signed
// like every CMS image (src/media). In the views' chunk, so the first page's JavaScript does not carry
// it; the header shows the site's title until it arrives (and beside it, unless the logo is a wordmark).
import { use } from 'react';
import type { Shell } from '@/cms/contract';
import { useMediaUrl } from '@/media/signer';
import { mediaFor } from '@/views/data';

type Site = Shell['sites'][number];

const isUrl = (value: string) => /^https?:\/\//.test(value);
/** A storage key looks like a path with a file extension (an emoji or an icon name does not). */
export const isMediaKey = (value: string) => !isUrl(value) && /\/[^/]+\.[a-z0-9]+$/i.test(value);

export function SiteLogo({ site }: { site: Site }) {
	const logo = site.logo ?? '';
	const wordmark = !!site.logo_wordmark;
	const alt = wordmark ? (site.logo_alt ?? site.logo_name ?? site.title ?? '') : '';
	const className = wordmark ? 'h-[39px] w-auto' : 'h-7 w-auto';
	if (isUrl(logo)) return <img src={logo} alt={alt} className={className} />;
	if (!isMediaKey(logo)) return null;
	return <MediaLogo logo={logo} alt={alt} className={className} />;
}

function MediaLogo({ logo, alt, className }: { logo: string; alt: string; className: string }) {
	const row = use(mediaFor([logo])).get(logo);
	const url = useMediaUrl(row);
	if (!url) return null;
	return <img src={url} alt={alt} {...(row?.width && row.height ? { width: row.width, height: row.height } : {})} fetchPriority="high" className={className} />;
}
