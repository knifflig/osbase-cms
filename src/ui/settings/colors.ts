/**
 * The sub-page Colours of the theme: an entry per colour token, each with a dropdown of Default, the
 * named colours (./swatches.ts) and Custom. Custom shows a field for a colour code (validated with
 * themeColor, as the database does) next to Obsidian's colour picker; both write the same value. The
 * field and the picker are one rendered row, so each follows the other without redrawing the page
 * (a redraw would close the picker while it is open).
 */
import type { ColorComponent, SettingDefinitionPage, TextComponent } from 'obsidian';
import { THEME_COLORS, type ThemeColor, themeColor } from '../../core/settings/theme';
import { COLOR_CHOICES, colorLabel, pickerHex } from './swatches';
import type { OsbaseCmsSettingTab } from './tab';

export const COLOR_NAMES: Record<ThemeColor, [string, string]> = {
	background: ['Background', 'The page background.'],
	foreground: ['Text', 'The colour of the text.'],
	muted: ['Muted text', 'Dates, captions and other quiet text.'],
	accent: ['Accent', 'Links, the current menu item and the focus ring.'],
	border: ['Lines', 'Borders and dividers.'],
	surface: ['Surface', 'Cards, code blocks and other raised areas.'],
	primary: ['Buttons', 'The background of main buttons.'],
	primaryForeground: ['Button text', 'The text on main buttons.'],
};

/** Control key of a token's dropdown; the choice is derived from theme.colors.<token> (see tab.ts). */
export function colorChoiceKey(c: ThemeColor): string {
	return `theme.colorChoice.${c}`;
}

const CODE_DESC = 'A CSS colour, e.g. #0b5f8a, rgb(11 95 138) or light-dark(#ffffff, #111111). The picker fills in a hex code.';
const CODE_INVALID = 'Enter a CSS colour (no url() or image).';

export function colorsPage(tab: OsbaseCmsSettingTab): SettingDefinitionPage {
	const colors = () => tab.plugin.settings.theme.colors;
	return {
		type: 'page',
		name: 'Colours',
		desc: "The colours of the website, each over the preset's.",
		displayValue: () => {
			const set = THEME_COLORS.filter((c) => colors()[c] !== '').length;
			return set === 0 ? 'Default' : `${set} set`;
		},
		items: [
			{
				type: 'group',
				items: THEME_COLORS.map((c) => ({
					type: 'page' as const,
					name: COLOR_NAMES[c][0],
					desc: COLOR_NAMES[c][1],
					displayValue: () => colorLabel(colors()[c]),
					items: [
						{
							type: 'group' as const,
							items: [
								{ name: 'Colour', desc: `${COLOR_NAMES[c][1]} Default keeps the preset's.`, control: { type: 'dropdown' as const, key: colorChoiceKey(c), options: COLOR_CHOICES } },
								{
									name: 'Colour code',
									desc: CODE_DESC,
									aliases: ['colour picker', 'color'],
									visible: () => tab.isCustomColor(c),
									render: (setting) => {
										let text: TextComponent | null = null;
										let picker: ColorComponent | null = null;
										// Obsidian's picker reports its own setValue as a change: ignore that one, or it would rewrite the field while typing
										let typing = false;
										const save = (v: string) => void tab.setControlValue(`theme.colors.${c}`, v);
										setting.addText((t) => {
											text = t;
											t.setPlaceholder('#0b5f8a')
												.setValue(colors()[c])
												.onChange((v) => {
													const ok = v.trim() === '' || themeColor(v) !== '';
													setting.setDesc(ok ? CODE_DESC : CODE_INVALID);
													if (!ok) return;
													const hex = pickerHex(v);
													typing = true;
													if (hex !== null) picker?.setValue(hex);
													typing = false;
													save(v);
												});
										});
										setting.addColorPicker((p) => {
											picker = p;
											p.setValue(pickerHex(colors()[c]) ?? '#000000').onChange((v) => {
												if (typing) return;
												text?.setValue(v);
												setting.setDesc(CODE_DESC);
												save(v);
											});
										});
									},
								},
							],
						},
					],
				})),
			},
		],
	};
}
