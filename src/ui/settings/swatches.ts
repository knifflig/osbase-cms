/**
 * The named colours of Publishing → Theme → Colours, and which choice of the
 * dropdown a stored colour shows. The stored value stays a CSS colour (theme.colors.<token>, '' = the
 * preset's); the choice is derived from it: '' is Default, a named colour's code is that name, anything
 * else is Custom. Pure, so the unit tests check the mapping without Obsidian.
 */

/** Mid-tone colours that read on light and dark backgrounds (after Tailwind's 600 shades), plus black and white. */
export const SWATCHES = {
	black: ['Black', '#000000'],
	white: ['White', '#ffffff'],
	slate: ['Slate', '#475569'],
	stone: ['Stone', '#57534e'],
	red: ['Red', '#dc2626'],
	orange: ['Orange', '#ea580c'],
	amber: ['Amber', '#d97706'],
	green: ['Green', '#16a34a'],
	teal: ['Teal', '#0d9488'],
	blue: ['Blue', '#2563eb'],
	indigo: ['Indigo', '#4f46e5'],
	violet: ['Violet', '#7c3aed'],
	pink: ['Pink', '#db2777'],
} as const satisfies Record<string, readonly [string, string]>;

export type Swatch = keyof typeof SWATCHES;
export type ColorChoice = 'default' | Swatch | 'custom';

/** The dropdown's options, in order: Default, the named colours, Custom. */
export const COLOR_CHOICES: Record<ColorChoice, string> = {
	default: 'Default',
	...(Object.fromEntries(Object.entries(SWATCHES).map(([k, [name]]) => [k, name])) as Record<Swatch, string>),
	custom: 'Custom',
};

function isSwatch(v: string): v is Swatch {
	return Object.prototype.hasOwnProperty.call(SWATCHES, v);
}

/** The named colour whose code is `value` (any case, spaces around ignored); null if none. */
export function swatchOf(value: string): Swatch | null {
	const v = value.trim().toLowerCase();
	const hit = (Object.keys(SWATCHES) as Swatch[]).find((k) => SWATCHES[k][1] === v);
	return hit ?? null;
}

/** The choice a stored colour shows; `custom` once the user picked Custom, whatever the value. */
export function colorChoice(value: string, pickedCustom = false): ColorChoice {
	if (pickedCustom) return 'custom';
	if (value.trim() === '') return 'default';
	return swatchOf(value) ?? 'custom';
}

/** The stored value after choosing `choice`: '' for Default, the code of a named colour; Custom keeps `current`. */
export function colorValue(choice: string, current: string): string {
	if (choice === 'default') return '';
	if (isSwatch(choice)) return SWATCHES[choice][1];
	return current;
}

/** The entry's summary: Default, a colour's name, or the code itself. */
export function colorLabel(value: string): string {
	const choice = colorChoice(value);
	return choice === 'custom' ? value.trim() : COLOR_CHOICES[choice];
}

/**
 * A 6-digit hex code for the colour picker: the value if it is one; 3 or 4 digits are widened, and the
 * transparency of 4 or 8 digits is left out (Obsidian's picker has none); else null.
 */
export function pickerHex(value: string): string | null {
	const v = value.trim().toLowerCase();
	const long = /^#([0-9a-f]{6})([0-9a-f]{2})?$/.exec(v);
	if (long !== null) return `#${long[1]!}`;
	const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])([0-9a-f])?$/.exec(v);
	return short === null ? null : `#${short[1]!.repeat(2)}${short[2]!.repeat(2)}${short[3]!.repeat(2)}`;
}

/** Whether a hex code has a transparency (4 or 8 digits), which the picker can't show. */
export function hasAlpha(value: string): boolean {
	return /^#([0-9a-f]{4}|[0-9a-f]{8})$/i.test(value.trim());
}

export const CODE_DESC = 'Any hex code (#rgb, #rgba, #rrggbb, #rrggbbaa) or CSS colour, for example rgb(11 95 138) or light-dark(#ffffff, #111111) for light and dark mode. The picker fills in a hex code.';
export const CODE_INVALID = 'Enter a hex code like #8c3b19 or another CSS colour (no url() or image).';
/** For a colour the picker can't show (light-dark(), var(), rgb(), a name): the picker shows NEUTRAL until it is used. */
export const NOT_HEX = 'Not a hex code: change it here to replace it.';
/** For a hex code with transparency: the picker shows it opaque. */
export const ALPHA = 'A hex code with transparency: the picker shows it without, and using the picker replaces it.';
export const NEUTRAL = '#808080';

/** The row's description for a stored or typed colour. */
export function codeDesc(v: string): string {
	if (hasAlpha(v)) return ALPHA;
	return v.trim() !== '' && pickerHex(v) === null ? NOT_HEX : CODE_DESC;
}

