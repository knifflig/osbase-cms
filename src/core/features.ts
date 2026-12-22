/**
 * What the CMS does, as the settings page Other features lists it (publishing has a page of its own,
 * Publishing: src/ui/settings/publishing.ts). A **mandatory** feature is always on and brings
 * a lean solution of its own; an **optional** one is off until the user turns it on (its value is
 * `settings.features[id]`). Each feature names its complementary community plugins: a **required**
 * plugin must be enabled to turn an optional feature on; any other one adds options. A mandatory
 * feature never has a required plugin (the type MandatoryFeature enforces it, a test checks the list).
 *
 * Own code: Obsidian has no registry of a plugin's features or of plugins that complement each other.
 */

export interface FeaturePlugin {
	/** The plugin's id in its manifest. */
	id: string;
	name: string;
	/** What it adds to the feature, shown on the feature's page. */
	adds: string;
	required: boolean;
}

/** The optional features, in settings order. Their ids are the keys of `settings.features`. */
export const OPTIONAL_FEATURES = ['multipage', 'javascript'] as const;
export type OptionalFeatureId = (typeof OPTIONAL_FEATURES)[number];

interface FeatureBase {
	id: string;
	name: string;
	/** One sentence: what the feature does. */
	desc: string;
}

export interface MandatoryFeature extends FeatureBase {
	mandatory: true;
	complements: ReadonlyArray<FeaturePlugin & { required: false }>;
}

export interface OptionalFeature extends FeatureBase {
	id: OptionalFeatureId;
	mandatory: false;
	complements: readonly FeaturePlugin[];
	/** Coming in a later version: listed, but it can't be opened or turned on (always off in the settings). */
	locked?: true;
}

export type Feature = MandatoryFeature | OptionalFeature;

export const FRONT_MATTER_TITLE = 'obsidian-front-matter-title-plugin';
export const PRETTY_PROPERTIES = 'pretty-properties';
export const BASES_CMS = 'bases-cms';
export const FOLDER_NOTES = 'folder-notes';
export const JS_ENGINE = 'js-engine';

export const FEATURES: readonly Feature[] = [
	{
		id: 'properties',
		name: 'Properties',
		mandatory: true,
		desc: 'Give each note a title, pictures and other details that your website shows.',
		complements: [
			{ id: FRONT_MATTER_TITLE, name: 'Front Matter Title', adds: "Shows each note's title instead of its file name in Obsidian.", required: false },
			{ id: PRETTY_PROPERTIES, name: 'Pretty Properties', adds: "Shows a note's cover, banner and icon at the top of the note.", required: false },
		],
	},
	{
		id: 'templates',
		name: 'Templates',
		mandatory: true,
		desc: 'Start new notes, sub-pages and media notes with the properties they need already in place.',
		complements: [],
	},
	{
		id: 'media',
		name: 'Media',
		mandatory: true,
		desc: 'Describe your images and other files with alternative text, a caption, a credit and a size.',
		complements: [],
	},
	{
		id: 'dashboard',
		name: 'Dashboard',
		mandatory: true,
		desc: 'See all your pages, content, drafts and scheduled notes in one overview.',
		complements: [{ id: BASES_CMS, name: 'Bases CMS', adds: 'Shows the dashboard as cards and lets you publish many notes at once.', required: false }],
	},
	{
		id: 'checks',
		name: 'Checks',
		mandatory: true,
		desc: 'Find out what keeps a note, or all your content, from going online.',
		complements: [],
	},
	{
		id: 'commands',
		name: 'Commands',
		mandatory: true,
		desc: "Run the CMS's actions from Obsidian's command palette.",
		complements: [],
	},
	{
		id: 'multipage',
		name: 'Multipage content',
		mandatory: false,
		desc: 'Write a book, course or series as one post of several pages, with links to the previous and next page.',
		complements: [{ id: FOLDER_NOTES, name: 'Folder notes', adds: "Opens a multipage post's first page when you click its folder.", required: true }],
	},
	// TODO(javascript): the integration with JS Engine (https://github.com/mprojectscode/obsidian-js-engine-plugin):
	// what a note's JavaScript may do on the website, how it is sandboxed and how the reader opts in. Until
	// then the feature is locked: listed as coming, always off (normalizeFeatures, cms.normalize_config).
	{
		id: 'javascript',
		name: 'Enable JavaScript',
		mandatory: false,
		locked: true,
		desc: 'Run JavaScript from your notes on your website, written with JS Engine.',
		complements: [{ id: JS_ENGINE, name: 'JS Engine', adds: 'Runs JavaScript in your notes, the code the website would run too.', required: true }],
	},
];

export const DEFAULT_FEATURES: Record<OptionalFeatureId, boolean> = { multipage: false, javascript: false };

/** Whether an optional feature is still to come: listed, but it can't be opened or turned on. */
export function isLockedFeature(id: OptionalFeatureId): boolean {
	const f = FEATURES.find((x) => x.id === id);
	return f !== undefined && !f.mandatory && f.locked === true;
}

export function featureById(id: string): Feature | undefined {
	return FEATURES.find((f) => f.id === id);
}

/** Whether an id names an optional feature. */
export function isOptionalFeature(id: string): id is OptionalFeatureId {
	return (OPTIONAL_FEATURES as readonly string[]).includes(id);
}
