/**
 * The named colours of Website → Preview in Obsidian → Theme → Colours, and which choice of the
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

/** A 6-digit hex code for the colour picker: the value if it is one (3 digits are widened), else null. */
export function pickerHex(value: string): string | null {
	const v = value.trim().toLowerCase();
	if (/^#[0-9a-f]{6}$/.test(v)) return v;
	const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(v);
	return short === null ? null : `#${short[1]!.repeat(2)}${short[2]!.repeat(2)}${short[3]!.repeat(2)}`;
}
