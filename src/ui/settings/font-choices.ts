/**
 * The fonts the picker of Publishing → Theme → Fonts offers: the built-in stacks (only fonts on the
 * reader's own system), then the site's custom fonts while they are on, each with the CSS font-family
 * its sample line is set in. Pure, so the unit tests check the list without Obsidian. Fonts of this
 * computer are not offered: the website's visitors don't have them.
 */
import { CUSTOM_FONT_FALLBACK, customFontChoice, customFontOf, type CustomFont, THEME_FONT_STACKS, THEME_FONTS, type ThemeFont, type ThemeFontChoice, type ThemeFontType, type ThemeSettings } from '../../core/settings/theme';

export const FONT_NAMES: Record<ThemeFont, string> = { default: 'Default', 'system-sans': 'System sans-serif', 'system-serif': 'System serif', rounded: 'Rounded', humanist: 'Humanist', slab: 'Slab serif', mono: 'Monospace' };

export interface FontOption {
	choice: ThemeFontChoice;
	/** The name the picker shows and searches. */
	label: string;
	/** What it is: the app's own, a built-in stack or a custom font with its source. */
	detail: string;
	/** The CSS font-family of its sample; 'inherit' for Default. */
	family: string;
	/** The custom font, to load for the sample. */
	custom: CustomFont | null;
}

/** The CSS font-family of a choice for a kind of text, as the website writes it. */
export function fontFamily(choice: ThemeFontChoice, type: ThemeFontType = 'text'): string {
	const name = customFontOf(choice);
	if (name !== null) return `"${name}", ${CUSTOM_FONT_FALLBACK[type]}`;
	return choice === 'default' ? 'inherit' : THEME_FONT_STACKS[choice as Exclude<ThemeFont, 'default'>];
}

/** The picker's list: Default, the built-in stacks, then the custom fonts (while custom fonts are on). */
export function fontOptions(theme: ThemeSettings, type: ThemeFontType = 'text'): FontOption[] {
	const builtIn = THEME_FONTS.map((f): FontOption => ({
		choice: f,
		label: FONT_NAMES[f],
		detail: f === 'default' ? "The app's own font" : 'Fonts on the visitor\'s device',
		family: fontFamily(f, type),
		custom: null,
	}));
	const custom = theme.customFonts.enabled
		? theme.customFonts.fonts.map((f): FontOption => ({
				choice: customFontChoice(f.name),
				label: f.name,
				detail: f.source === 'file' ? `Custom font: ${f.file || 'no file yet'}` : `Custom font: ${f.url || 'no address yet'}`,
				family: fontFamily(customFontChoice(f.name), type),
				custom: f,
			}))
		: [];
	return [...builtIn, ...custom];
}

/** The name a font choice shows: a built-in stack's name, a custom font's own name (marked when custom fonts are off). */
export function fontLabel(theme: ThemeSettings, choice: ThemeFontChoice): string {
	const name = customFontOf(choice);
	if (name === null) return FONT_NAMES[choice as ThemeFont];
	return theme.customFonts.enabled ? name : `${name} (custom fonts off)`;
}
