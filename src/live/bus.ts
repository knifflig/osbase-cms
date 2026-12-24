// Which content bases and collections changed (live updates, src/live/realtime.ts): a listing view
// subscribes and reloads its entries when its base is named, or on 'all'. Tiny, so views can import it.
type Listener = (bases: readonly string[] | 'all') => void;

const listeners = new Set<Listener>();

export function onListingChange(listener: Listener): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

export function emitListingChange(bases: readonly string[] | 'all'): void {
	for (const listener of listeners) listener(bases);
}
