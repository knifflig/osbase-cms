'use no memo';
// Light or dark (ReUI "Button Theme Toggle", @reui/c-button-61; ported from the starter's
// components/theme-toggle.tsx, on src/app/color-scheme.ts instead of next-themes): one icon button that
// switches to the other side. Sun and moon follow the page's side through the dark: variant. A plain
// <button> in the Button's classes (buttonVariants): Base UI's Button adds nothing a native button lacks
// here, and stays out of the first page's JavaScript.
import MoonIcon from 'lucide-react/icons/moon';
import SunIcon from 'lucide-react/icons/sun';
import { useTranslations } from 'use-intl';
import { setColorScheme, useColorScheme } from '@/app/color-scheme';
import { buttonVariants } from '@/components/ui/button-variants';

export function ThemeToggle() {
	const t = useTranslations('Theme');
	const dark = useColorScheme() === 'dark';
	const label = dark ? t('toLight') : t('toDark');
	const icon = 'size-4 transition-all duration-300 motion-reduce:transition-none';
	return (
		<button type="button" className={buttonVariants({ variant: 'outline', size: 'icon', className: 'relative' })} aria-label={label} title={label} onClick={() => setColorScheme(dark ? 'light' : 'dark')}>
			<SunIcon aria-hidden="true" className={`${icon} scale-100 rotate-0 dark:scale-0 dark:-rotate-90`} />
			<MoonIcon aria-hidden="true" className={`${icon} absolute scale-0 rotate-90 dark:scale-100 dark:rotate-0`} />
		</button>
	);
}
