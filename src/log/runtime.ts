/**
 * Sets up LogTape for the plugin and keeps its sinks: file, view (the Log tab), console and memory.
 *
 * LogTape keeps one configuration per JavaScript realm (its root logger is on globalThis), and every
 * Obsidian plugin shares the app's realm. So the plugin configures LogTape only while no one else has
 * (or the configuration is its own), and resets only its own configuration. If another plugin
 * configured LogTape first, `foreign` is true: records then go only to that configuration, and the
 * Logging settings say so.
 */
import { configureSync, getConfig, getConsoleSink, type Config, resetSync, type Sink, withFilter } from '@logtape/logtape';
import { DEFAULT_LOGGING } from '../core/settings/defaults';
import type { LoggingSettings } from '../core/settings/types';
import { targetFilter } from './levels';
import { ROOT } from './logger';
import type { FileRecord } from './record';
import { type FileSink } from './sinks/file';
import { MemorySink } from './sinks/memory';
import { LogBook } from './sinks/view';

type SinkId = 'file' | 'view' | 'console' | 'memory' | 'meta';

export class LogRuntime {
	readonly memory = new MemorySink();
	/** The records of the Log tab. */
	readonly book = new LogBook();
	private readonly console: Sink;
	private config: Config<SinkId, never> | null = null;
	settings: LoggingSettings = DEFAULT_LOGGING;
	/** Another plugin configured LogTape: this one's sinks are not installed. */
	foreign = false;

	constructor(
		readonly file: FileSink,
		consoleSink: Sink = getConsoleSink(),
	) {
		this.console = consoleSink;
	}

	/** (Re)configures LogTape for these settings. */
	apply(settings: LoggingSettings): void {
		this.settings = settings;
		const current = getConfig();
		if (current !== null && current !== this.config) {
			this.foreign = true;
			return;
		}
		this.foreign = false;
		const memoryLevel = settings.debug ? 'trace' : 'info';
		const config: Config<SinkId, never> = {
			reset: true,
			sinks: {
				file: withFilter(this.file.sink, targetFilter(settings, 'file')),
				view: withFilter(this.book.sink, targetFilter(settings, 'view')),
				console: withFilter(this.console, targetFilter(settings, 'console')),
				memory: withFilter(this.memory.sink, memoryLevel),
				meta: this.console,
			},
			loggers: [
				{ category: [ROOT], sinks: ['file', 'view', 'console', 'memory'], lowestLevel: 'trace' },
				// LogTape's own problems (a failing sink) go to the console only
				{ category: ['logtape', 'meta'], sinks: ['meta'], lowestLevel: 'warning' },
			],
		};
		configureSync(config);
		this.config = config;
	}

	/** Writes what is buffered, removes the configuration if it is ours. */
	async close(): Promise<void> {
		await this.file.flush();
		if (this.config !== null && getConfig() === this.config) resetSync();
		this.config = null;
	}

	recent(): readonly FileRecord[] {
		return this.memory.recent();
	}
}
