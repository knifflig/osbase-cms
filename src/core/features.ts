/**
 * What the CMS does, as the Features page lists it. A **mandatory** feature is always on and brings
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
export const OPTIONAL_FEATURES = ['multipage'] as const;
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
}

export type Feature = MandatoryFeature | OptionalFeature;

export const FRONT_MATTER_TITLE = 'obsidian-front-matter-title-plugin';
export const PRETTY_PROPERTIES = 'pretty-properties';
export const BASES_CMS = 'bases-cms';
export const FOLDER_NOTES = 'folder-notes';

export const FEATURES: readonly Feature[] = [
	{
		id: 'publishing',
		name: 'Publishing',
		mandatory: true,
		desc: 'Decide which notes go online, when, and at which address.',
		complements: [],
	},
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
];

export const DEFAULT_FEATURES: Record<OptionalFeatureId, boolean> = { multipage: false };

export function featureById(id: string): Feature | undefined {
	return FEATURES.find((f) => f.id === id);
}

/** Whether an id names an optional feature. */
export function isOptionalFeature(id: string): id is OptionalFeatureId {
	return (OPTIONAL_FEATURES as readonly string[]).includes(id);
}
