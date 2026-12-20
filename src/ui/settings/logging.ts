/**
 * Settings page "Logging": debug mode, and while it is on, the level per target and per area; how
 * long log files and the database's log rows are kept; the debug report.
 */
import type { SettingDefinitionItem, SettingGroupItem } from 'obsidian';
import { DEBUG_OFF_LEVELS } from '../../core/settings/defaults';
import { LOG_AREAS, LOG_LEVELS, type LogTarget } from '../../core/settings/types';
import { openLog } from '../../features/log/commands';
import { copyDebugReport } from '../../features/setup/commands';
import { action } from '../action';
import type { SupabaseCmsSettingTab } from './tab';

const LEVEL_NAMES: Record<string, string> = { trace: 'Trace', debug: 'Debug', info: 'Info', warning: 'Warning', error: 'Error', fatal: 'Fatal' };
const TARGETS: ReadonlyArray<readonly [LogTarget, string, string]> = [
	['file', 'Log file', 'Written to the logs folder of this plugin; the database reads it into cms_logs.'],
	['view', 'Log tab', 'Shown in the right sidebar; open it with Open log. Failed actions still show an alert.'],
	['console', 'Developer console', 'For developers: View → Toggle developer tools.'],
];
const AREA_NAMES: Record<string, string> = {
	settings: 'Settings',
	notes: 'New notes',
	structure: 'Folders, bases and collections',
	check: 'Checks',
	dashboard: 'Dashboard',
	setup: 'Database setup',
	vault: 'Vault access',
	jump: 'SupaBase Jump',
	log: 'Logging itself',
};

function describeOff(): string {
	const l = DEBUG_OFF_LEVELS;
	return `Off: warnings and errors go to the log file and the Log tab (${LEVEL_NAMES[l.view] ?? l.view} and up); nothing goes to the developer console.`;
}

export function loggingPage(tab: SupabaseCmsSettingTab): SettingDefinitionItem {
	const plugin = tab.plugin;
	const debug = () => plugin.settings.logging.debug;
	const levelOptions = { off: 'Off', ...LEVEL_NAMES };
	return {
		type: 'page',
		name: 'Logging',
		desc: 'Debug mode, log levels and how long logs are kept.',
		displayValue: () => (plugin.settings.logging.debug ? 'Debug mode on' : 'Debug mode off'),
		items: [
			{
				name: 'Logging is shared',
				desc: 'Another plugin set up the logging library first, so these settings have no effect until Obsidian restarts.',
				visible: () => plugin.logs.foreign,
				status: 'warning',
			},
			{ name: 'Debug mode', desc: `On: choose below what is logged where. ${describeOff()}`, control: { type: 'toggle', key: 'logging.debug' } },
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
					name: AREA_NAMES[area] ?? area,
					desc: 'Its own lowest level for every target that is on. Default: the targets\' levels.',
					control: { type: 'dropdown', key: `logging.areas.${area}`, options: { '': 'Default', ...Object.fromEntries(LOG_LEVELS.map((l) => [l, LEVEL_NAMES[l] ?? l])) } },
				})),
			},
			{
				name: 'Keep log files',
				desc: 'Days. Older log files are deleted from this device; the database keeps their rows.',
				control: { type: 'text', key: 'logging.fileDays', validate: (v) => (Number.isInteger(Number(v)) && Number(v) >= 1 ? undefined : 'Enter a whole number of days, at least 1.') },
			},
			{
				name: 'Keep database log rows',
				desc: 'Days. The database deletes older rows of cms_logs; 0 keeps them.',
				control: { type: 'text', key: 'logging.tableDays', validate: (v) => (Number.isInteger(Number(v)) && Number(v) >= 0 ? undefined : 'Enter a whole number of days, 0 or more.') },
			},
			{
				name: 'Open log',
				desc: 'The log tab in the right sidebar: the records of this session as they come. A counter in the status bar shows new warnings and errors.',
				action: action('log', 'Open log', () => openLog(plugin)),
			},
			{
				name: 'Copy debug report',
				desc: `Versions, the shape of these settings and the last log records, without keys or passwords. Log folder: ${plugin.logs.file.dir}.${plugin.logs.file.lastError === null ? '' : ` The log file can't be written: ${plugin.logs.file.lastError}`}`,
				action: action('log', 'Copy debug report', () => copyDebugReport(plugin)),
			},
		],
	};
}
