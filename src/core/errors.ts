/**
 * The plugin's error types, one per known source of failure. Each carries
 *  - `code`: stable, for logs and tests;
 *  - `message`: what happened, for the log (paths and names, never secrets);
 *  - `userMessage`: what the user sees in a notice: what failed and what to do;
 *  - `context`: the values that explain it, logged as structured properties;
 *  - `cause`: the error it wraps (from Obsidian, the image decoder…).
 *
 * Adapters (src/adapters) turn the exceptions of Obsidian's API into these; the UI boundary
 * (src/ui/action.ts) logs them and shows `userMessage`. Pure rules never throw: problems in notes are
 * findings, as the database's are rows in cms.issues.
 */

export type ErrorCode =
	| 'settings-load'
	| 'settings-save'
	| 'note-exists'
	| 'note-create'
	| 'note-not-found'
	| 'folder-create'
	| 'folder-exists'
	| 'folder-move'
	| 'frontmatter-write'
	| 'file-open'
	| 'file-read'
	| 'no-media-collection'
	| 'default-locked'
	| 'image-decode'
	| 'jump-missing'
	| 'internal-api'
	| 'log-write'
	| 'feature-plugin'
	| 'menu-discover'
	| 'plugin-setup'
	| 'plugin-enable'
	| 'website-node-only'
	| 'website-supabase'
	| 'website-unregistered'
	| 'website-host'
	| 'website-lookup'
	| 'website-site-key'
	| 'website-no-note'
	| 'website-previews-off'
	| 'website-download'
	| 'website-checksum'
	| 'website-unpack'
	| 'website-not-zip'
	| 'website-no-index'
	| 'website-bad-entry'
	| 'website-too-large'
	| 'clipboard'
	| 'font-import'
	| 'website-server'
	| 'unexpected';

export type ErrorContext = Readonly<Record<string, string | number | boolean | null>>;

export abstract class CmsError extends Error {
	abstract readonly code: ErrorCode;
	/** The error this one wraps. (Error's own `cause` needs ES2022 typings.) */
	readonly cause: unknown;

	constructor(
		message: string,
		readonly userMessage: string,
		readonly context: ErrorContext = {},
		cause?: unknown,
	) {
		super(message);
		this.name = new.target.name;
		this.cause = cause;
	}
}

/** The settings file could not be read or written. */
export class SettingsError extends CmsError {
	readonly code: 'settings-load' | 'settings-save';

	constructor(op: 'load' | 'save', cause?: unknown) {
		super(
			`Could not ${op} the settings (data.json).`,
			op === 'load'
				? 'Could not read the osBase CMS settings; the defaults are used until you change a setting. Details are in the log.'
				: 'Could not save the osBase CMS settings. Check that the vault folder is writable, then change the setting again.',
			{},
			cause,
		);
		this.code = op === 'load' ? 'settings-load' : 'settings-save';
	}
}

/** A vault file could not be read (the custom CSS file). */
export class FileReadError extends CmsError {
	readonly code = 'file-read';

	constructor(path: string, cause?: unknown) {
		super(`Could not read ${path}.`, `Could not read ${path}. Check that the file is readable, then change the setting again.`, { path }, cause);
	}
}

/** A note was to be created where one already exists. */
export class NoteExistsError extends CmsError {
	readonly code = 'note-exists';

	constructor(path: string) {
		super(`${path} already exists.`, `${path} already exists. Choose another title.`, { path });
	}
}

/** The vault refused to create a note. */
export class NoteCreateError extends CmsError {
	readonly code = 'note-create';

	constructor(path: string, cause?: unknown) {
		super(`Could not create ${path}.`, `Could not create ${path}. Check the title for characters your system does not allow in file names.`, { path }, cause);
	}
}

/** A note the action needs does not exist (any more). */
export class NotFoundError extends CmsError {
	readonly code = 'note-not-found';

	constructor(path: string) {
		super(`${path} does not exist.`, `${path} does not exist any more.`, { path });
	}
}

/** A folder could not be created or moved. */
export class FolderError extends CmsError {
	readonly code: 'folder-create' | 'folder-exists' | 'folder-move';

	constructor(op: 'create' | 'exists' | 'move', path: string, to: string | null = null, cause?: unknown) {
		const messages = {
			create: [`Could not create the folder ${path}.`, `Could not create the folder ${path}. A file of that name may be in the way.`],
			exists: [`${to ?? ''} already exists.`, `${to ?? ''} already exists; the folder ${path} and its setting stay as they were.`],
			move: [`Could not move ${path} to ${to ?? ''}.`, `Could not move the folder ${path} to ${to ?? ''}; the setting stays as it was.`],
		} as const;
		super(messages[op][0], messages[op][1], { path, to }, cause);
		this.code = `folder-${op}`;
	}
}

/** Autodiscover needs a menu item whose target is a note in a folder. */
export class MenuDiscoverError extends CmsError {
	readonly code = 'menu-discover';

	constructor(target: string) {
		super(`${target === '' ? 'The item' : target} is not a note in a folder.`, `Autodiscover needs a target that is a note in a folder, such as a section's folder note. ${target === '' ? 'Choose a target first.' : `${target} is not one.`}`, { target });
	}
}

/** Another plugin's settings could not be changed by Autosetup. */
export class PluginSetupError extends CmsError {
	readonly code = 'plugin-setup';

	constructor(plugin: string, cause?: unknown) {
		super(`Could not set up ${plugin}.`, `Could not change the settings of ${plugin}. Check that it is installed and enabled, then try again.`, { plugin }, cause);
	}
}

/** Another plugin could not be turned on from here (the setup helper's "Turn on"). */
export class PluginEnableError extends CmsError {
	readonly code = 'plugin-enable';

	constructor(plugin: string, cause?: unknown) {
		super(`Could not turn on ${plugin}.`, `Could not turn on ${plugin}. Turn it on yourself in Settings → Community plugins.`, { plugin }, cause);
	}
}

/** Obsidian could not write a note's properties, usually because its YAML is invalid. */
export class FrontmatterError extends CmsError {
	readonly code = 'frontmatter-write';

	constructor(path: string, cause?: unknown) {
		super(`Could not write the properties of ${path}.`, `Could not write the properties of ${path}. Fix its properties (they may not be valid YAML) and try again.`, { path }, cause);
	}
}

/** A note or file could not be opened in the workspace. */
export class FileOpenError extends CmsError {
	readonly code = 'file-open';

	constructor(path: string, cause?: unknown) {
		super(`Could not open ${path}.`, `${path} was created but could not be opened.`, { path }, cause);
	}
}

/** The settings have no media collection, so a media note has nowhere to go. */
export class NoMediaCollectionError extends CmsError {
	readonly code = 'no-media-collection';

	constructor() {
		super('There is no media collection in the settings.', 'There is no media collection in the settings.');
	}
}

/** A default entry of the settings was to be deleted or renamed. */
export class DefaultLockedError extends CmsError {
	readonly code = 'default-locked';

	constructor(what: string) {
		super(`${what} is a default.`, `${what.charAt(0).toUpperCase()}${what.slice(1)} is a default and can't be deleted.`, { what });
	}
}

/** An image could not be decoded to read its size (e.g. HEIC on desktop). Not fatal: the size stays empty. */
export class ImageDecodeError extends CmsError {
	readonly code = 'image-decode';

	constructor(path: string, cause?: unknown) {
		super(`Could not read the size of ${path}.`, `Could not read the size of ${path}; fill in width and height yourself.`, { path }, cause);
	}
}

/** SupaBase Jump is missing or not set up. Adapters degrade instead of throwing; this is logged. */
export class JumpUnavailableError extends CmsError {
	readonly code = 'jump-missing';

	constructor(reason: string) {
		super(`SupaBase Jump is not available: ${reason}.`, 'SupaBase Jump is not set up. Install it and finish its setup first.', { reason });
	}
}

/** An optional feature was turned on while a plugin it requires is not installed or not enabled. */
export class FeaturePluginError extends CmsError {
	readonly code = 'feature-plugin';

	constructor(feature: string, plugin: string, installed: boolean) {
		super(
			`${feature} needs the plugin ${plugin}, which is ${installed ? 'not enabled' : 'not installed'}.`,
			installed
				? `${feature} needs the plugin ${plugin}. Turn it on in Community plugins, then try again.`
				: `${feature} needs the plugin ${plugin}. Install and turn it on in Community plugins, then try again.`,
			{ feature, plugin, installed },
		);
	}
}

/** A font file chosen from disk could not be copied into the vault, or is no font file. */
export class FontImportError extends CmsError {
	readonly code = 'font-import';

	constructor(name: string, reason: 'not-a-font' | 'write', cause?: unknown) {
		super(
			reason === 'not-a-font' ? `${name} is no .woff2, .woff, .ttf or .otf file.` : `Could not copy ${name} into the vault.`,
			reason === 'not-a-font'
				? `${name} is no font file. Choose a .woff2, .woff, .ttf or .otf file.`
				: `Could not copy ${name} into the vault. Check that the attachments folder is writable, then try again.`,
			{ name, reason },
			cause,
		);
	}
}

/** An Obsidian internal the plugin relies on is missing in this Obsidian version. */
export class InternalApiError extends CmsError {
	readonly code = 'internal-api';

	constructor(api: string, userMessage: string) {
		super(`Obsidian has no ${api} in this version.`, userMessage, { api });
	}
}

/** A log file could not be written or removed. Logged as a warning to the other sinks (the file is the broken sink). */
export class LogWriteError extends CmsError {
	readonly code = 'log-write';

	constructor(path: string, cause?: unknown) {
		super(`Could not write the log file ${path}.`, `Could not write the log file ${path}.`, { path }, cause);
	}
}

/** The website preview can't start: what is missing, and where to set it. */
export class WebsiteSetupError extends CmsError {
	readonly code: 'website-node-only' | 'website-supabase' | 'website-unregistered';

	/**
	 * `node-only`: a step that needs Node's modules (the local server and the computer's cache folder,
	 * src/adapters/node.ts) was reached outside the desktop app; `detail` names the module.
	 * `unregistered`: the database says the vault is no site of the signed-in user (src/features/website/site-key.ts).
	 */
	constructor(reason: 'node-only' | 'supabase' | 'unregistered', detail = '') {
		const messages = {
			'node-only': [
				`Node's ${detail === '' ? 'modules are' : `module ${detail} is`} only in the desktop app: the local website server and its cache folder can't be used here.`,
				'This part of the website preview needs the desktop app.',
			],
			supabase: [
				`SupaBase Jump has no ${detail === '' ? 'Supabase URL, Anon key or vault ID' : detail}.`,
				'The website reads from the Supabase project SupaBase Jump syncs with. Install SupaBase Jump and finish its setup first.',
			],
			unregistered: ['The vault is not registered as a site.', 'This vault has no website yet. Open the website preview and follow the setup helper to register it.'],
		} as const;
		super(messages[reason][0], messages[reason][1], { reason, detail });
		this.code = ({ 'node-only': 'website-node-only', supabase: 'website-supabase', unregistered: 'website-unregistered' } as const)[reason];
	}
}

/**
 * The website build could not be put where the preview loads it from on a phone or tablet (the app's
 * cache folder through Capacitor, or the plugin's folder): `op` names the step.
 */
export class WebsiteHostError extends CmsError {
	readonly code = 'website-host';

	constructor(op: string, where: 'cache' | 'vault', cause?: unknown) {
		super(
			`The website build could not ${op} in the ${where === 'cache' ? "app's cache folder" : "plugin's folder"}.`,
			'Could not prepare the website on this device. Check that there is free space, then try again.',
			{ op, where },
			cause,
		);
	}
}

/** cms_note_paths could not be read through SupaBase Jump's sign-in (logged; the preview shows the home page). */
export class NoteLookupError extends CmsError {
	readonly code = 'website-lookup';

	constructor(site: string, cause?: unknown) {
		super(`Could not read the addresses of the notes of ${site}.`, 'Could not find the page of this note; the website shows its home page.', { site }, cause);
	}
}

/**
 * cms_site_key could not be read through SupaBase Jump's sign-in (an older database without it, offline):
 * logged at debug; the plugin uses the key made from the vault id instead.
 */
export class SiteKeyLookupError extends CmsError {
	readonly code = 'website-site-key';

	constructor(vaultId: string, cause?: unknown) {
		super(`Could not read the site key of vault ${vaultId}.`, 'Could not find the website of this vault; check that SupaBase Jump is signed in, then try again.', { vault: vaultId }, cause);
	}
}

/** "Edit note": the page the preview shows has no note this vault knows. */
export class WebsiteNoNoteError extends CmsError {
	readonly code = 'website-no-note';

	constructor(address: string) {
		super(`No note has the address ${address}.`, 'This page has no note in this vault. If it should, check that SupaBase Jump is signed in and has synced, then try again.', { address });
	}
}

/** Open in browser found no local preview server: Previews are off (or the plugin is unloading). */
export class WebsitePreviewsOffError extends CmsError {
	readonly code = 'website-previews-off';

	constructor() {
		super('There is no local preview server to open the page from.', 'Turn Previews on to open the page in your browser.');
	}
}

/** Where the user picks a custom app, as the messages name it. */
export const CUSTOM_APP_SETTING = 'Settings → osBase CMS → Publishing → Use custom app';

/** The website build's size limit, as the messages name it. */
const MAX_WEBSITE_TEXT = '100 MB';

/** Why a website build could not be used; `unpack` is only a failed write of the unpacked files. */
export type WebsiteBuildOp = 'download' | 'checksum' | 'unpack' | 'not-zip' | 'no-index' | 'bad-entry' | 'too-large';

/**
 * The website build could not be fetched, did not match its checksum, was no usable website zip
 * (not a zip, no index.html at its top level, a file with an unsafe name, larger than 100 MB), or its
 * files could not be written.
 */
export class WebsiteBuildError extends CmsError {
	readonly code: `website-${WebsiteBuildOp}`;

	/** `zip`: the zip's file name, when it is not `website-<version>.zip` (the delivered app's, src/core/website/release.ts). */
	constructor(op: WebsiteBuildOp, context: { url: string; version: string; repo: string; zip?: string }, cause?: unknown) {
		const { version, repo } = context;
		const zip = context.zip ?? `website-${version}.zip`;
		const fix = `Ask the app's maker for a fixed release, or turn off ${CUSTOM_APP_SETTING} to use the app osBase CMS delivers.`;
		const messages: Record<WebsiteBuildOp, readonly [string, string]> = {
			download: [
				`Could not download ${context.url}.`,
				`Could not download the website for version ${version} from ${repo}. Check your internet connection and ${CUSTOM_APP_SETTING} (off uses the app osBase CMS delivers), then try again.`,
			],
			checksum: [
				`${context.url} does not match its checksum.`,
				`The website downloaded from ${repo} does not match its checksum, so it was not used. Try again; if it happens again, check ${CUSTOM_APP_SETTING} (off uses the app osBase CMS delivers).`,
			],
			unpack: [`Could not unpack ${context.url}.`, `Could not unpack the website for version ${version}. Check that the plugin folder is writable, then try again.`],
			'not-zip': [`${context.url} is not a zip file.`, `The release's ${zip} from ${repo} is not a zip file. ${fix}`],
			'no-index': [`${context.url} has no index.html at its top level.`, `The release's ${zip} from ${repo} has no index.html at its top level. ${fix}`],
			'bad-entry': [`${context.url} holds a file with an unsafe name.`, `The release's ${zip} from ${repo} holds a file with an unsafe name (outside its folder), so it was not used. ${fix}`],
			'too-large': [`${context.url} is larger than ${MAX_WEBSITE_TEXT}.`, `The release's ${zip} from ${repo} is larger than ${MAX_WEBSITE_TEXT}, downloaded or unpacked, so it was not used. ${fix}`],
		};
		super(messages[op][0], messages[op][1], context, cause);
		this.code = `website-${op}`;
	}
}

/** A text could not be copied to the clipboard (the system refused it). */
export class ClipboardError extends CmsError {
	readonly code = 'clipboard';

	constructor(what: string, cause?: unknown) {
		super(`Could not copy the ${what} to the clipboard.`, `Could not copy the ${what}. Select it and copy it with Cmd/Ctrl+C instead.`, { what }, cause);
	}
}

/** The local server for the website could not start. */
export class WebsiteServerError extends CmsError {
	readonly code = 'website-server';

	constructor(ports: string, cause?: unknown) {
		super(`The website server could not listen on any of the ports ${ports}.`, `Could not start the website on this computer: the ports ${ports} are taken or blocked. Close the program using them, then try again.`, { ports }, cause);
	}
}

/** Anything else: a bug or an error of a kind not foreseen. The log keeps the original. */
export class UnexpectedError extends CmsError {
	readonly code = 'unexpected';

	constructor(action: string, cause: unknown) {
		super(`${action} failed: ${describe(cause)}`, `Something went wrong: ${action}. Details are in the log.`, { action }, cause);
	}
}

/** A short description of any thrown value. */
export function describe(e: unknown): string {
	if (e instanceof Error) return `${e.name}: ${e.message}`;
	if (typeof e === 'string') return e;
	try {
		return JSON.stringify(e) ?? String(e);
	} catch {
		// a cyclic or exotic value: its type is all there is to say
		return typeof e;
	}
}

/** `e` as a CmsError: itself, or wrapped as unexpected. */
export function asCmsError(e: unknown, action: string): CmsError {
	return e instanceof CmsError ? e : new UnexpectedError(action, e);
}
