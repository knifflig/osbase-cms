/**
 * The one boundary for errors: every command, modal submit, menu item and settings button runs its
 * work through `runAction`. A failure is logged at error with its code, context and cause, and the
 * user sees its `userMessage` in a notice; nothing else catches errors to report them. So no action
 * ends in an unhandled promise rejection.
 */
import { Notice } from 'obsidian';
import { asCmsError } from '../core/errors';
import type { LogArea } from '../core/settings/types';
import { logger } from '../log/logger';
import { errorData } from '../log/record';

/** Runs `fn`; on failure logs it and shows its message. Resolves to the result, or undefined after a failure. */
export async function runAction<T>(area: LogArea, action: string, fn: () => Promise<T> | T): Promise<T | undefined> {
	try {
		return await fn();
	} catch (e) {
		const err = asCmsError(e, action);
		logger(area).error('{action} failed: {reason}', { action, reason: err.message, code: err.code, ...err.context, error: errorData(err), notified: true });
		new Notice(err.userMessage);
		return undefined;
	}
}

/** A callback for Obsidian (command, button, menu item) that runs `fn` through runAction. */
export function action(area: LogArea, name: string, fn: () => unknown): () => void {
	return () => void runAction(area, name, fn);
}
