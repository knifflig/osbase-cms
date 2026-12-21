/**
 * Settings page "Logging": debug mode, and while it is on, the level per target and per area; how
 * long log files and the database's log rows are kept; the debug report.
 */
import type { SettingDefinitionItem, SettingGroupItem } from 'obsidian';
import { DEBUG_OFF_LEVELS } from '../../core/settings/defaults';
import { LOG_AREAS, LOG_LEVELS, type LogArea, type LogTarget } from '../../core/settings/types';
import { openLog } from '../../features/log/commands';
import { showDebugReport } from '../../features/setup/commands';
import { action } from '../action';
import type { OsbaseCmsSettingTab } from './tab';

const LEVEL_NAMES: Record<string, string> = { trace: 'Trace', debug: 'Debug', info: 'Info', warning: 'Warning', error: 'Error', fatal: 'Fatal' };
const TARGETS: ReadonlyArray<readonly [LogTarget, string, string]> = [
	['file', 'Log file', "Saved in the plugin's logs folder and copied to the database."],
	['view', 'Log tab', 'A tab in the right sidebar; open it with Open log. Failed actions still show an alert.'],
	['console', 'Developer console', 'For developers: View → Toggle developer tools.'],
];
/** A name for every area: typed by LogArea, so a new area without a name does not compile. */
const AREA_NAMES: Record<LogArea, string> = {
	settings: 'Settings',
	notes: 'New notes',
	structure: 'Folders, bases and collections',
	check: 'Checks',
	dashboard: 'Dashboard',
	setup: 'Database setup',
	vault: 'Vault access',
	jump: 'SupaBase Jump',
	log: 'Logging itself',
	website: 'Website preview',
};

function describeOff(): string {
	const l = DEBUG_OFF_LEVELS;
	return `Off: only warnings and errors are recorded, in the log file and the Log tab (${LEVEL_NAMES[l.view] ?? l.view} and up), and nothing in the developer console.`;
}

export function loggingPage(tab: OsbaseCmsSettingTab): SettingDefinitionItem {
	const plugin = tab.plugin;
	const debug = () => plugin.settings.logging.debug;
	const levelOptions = { off: 'Off', ...LEVEL_NAMES };
	return {
		type: 'page',
		name: 'Logging',
		desc: 'Records of what the plugin does, to help find the cause when something goes wrong.',
		displayValue: () => (plugin.settings.logging.debug ? 'Debug mode on' : 'Debug mode off'),
		items: [
			{
				name: 'Logging is shared',
				desc: 'Another plugin started logging first, so these settings take effect only after Obsidian restarts.',
				visible: () => plugin.logs.foreign,
				status: 'warning',
			},
			{ name: 'Debug mode', desc: `On: choose below what is recorded and where. ${describeOff()}`, control: { type: 'toggle', key: 'logging.debug' } },
			...TARGETS.map(([target, name, desc]): SettingDefinitionItem => ({
				name,
				desc,
				visible: debug,
				control: { type: 'dropdown', key: `logging.levels.${target}`, options: levelOptions },
			})),
			{
				type: 'group',
				heading: 'Areas',
				visible: debug,
				items: LOG_AREAS.map((area): SettingGroupItem => ({
					name: AREA_NAMES[area],
					desc: 'How much to record from this part of the plugin. Default: the levels above.',
					control: { type: 'dropdown', key: `logging.areas.${area}`, options: { '': 'Default', ...Object.fromEntries(LOG_LEVELS.map((l) => [l, LEVEL_NAMES[l] ?? l])) } },
				})),
			},
			{
				name: 'Keep log files',
				desc: 'How many days log files stay on this device. The database keeps its copy.',
				control: { type: 'text', key: 'logging.fileDays', validate: (v) => (Number.isInteger(Number(v)) && Number(v) >= 1 ? undefined : 'Enter a whole number of days, at least 1.') },
			},
			{
				name: 'Keep database log rows',
				desc: 'How many days the database keeps log records. 0 keeps them forever.',
				control: { type: 'text', key: 'logging.tableDays', validate: (v) => (Number.isInteger(Number(v)) && Number(v) >= 0 ? undefined : 'Enter a whole number of days, 0 or more.') },
			},
			{
				name: 'Open log',
				desc: 'See what the plugin records in this session as it happens, in the right sidebar. The status bar counts new warnings and errors.',
				action: action('log', 'Open log', () => openLog(plugin)),
			},
			{
				name: 'Show debug report',
				desc: `Shows what helps others find a problem: versions, the shape of these settings and the latest log records, without keys or passwords. Log folder: ${plugin.logs.file.dir}.${plugin.logs.file.lastError === null ? '' : ` The log file can't be written: ${plugin.logs.file.lastError}`}`,
				action: action('log', 'Show debug report', () => showDebugReport(plugin)),
			},
		],
	};
}
