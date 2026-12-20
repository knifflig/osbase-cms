/** Asks before a change the user may not want (Obsidian's ConfirmationModal, 1.13); `confirm` runs on the action. */
import { type App, ConfirmationModal } from 'obsidian';

export function confirmAction(app: App, heading: string, message: string, action: string, confirm: () => void): void {
	const modal = new ConfirmationModal(app);
	modal.setTitle(heading);
	modal.setContent(message);
	modal.addButton((b) => b.setButtonText(action).setDestructive().setCta().onClick(() => confirm()));
	modal.addCancelButton();
	modal.open();
}
