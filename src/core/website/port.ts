/**
 * The local server's port. Fixed per vault, because the website's origin includes the port and its
 * sign-in session lives in that origin's localStorage: derived from the vault's id into PORT_RANGE,
 * the next one up (wrapping round) when taken, then kept in the settings.
 */

/** The ports the preview uses: few other programs listen there (not IANA-assigned as a block). */
export const PORT_RANGE = { first: 47000, last: 47999 } as const;

/** FNV-1a, 32 bit: a stable, well-spread number for a text. */
function fnv1a(text: string): number {
	let h = 0x811c9dc5;
	for (const b of new TextEncoder().encode(text)) {
		h ^= b;
		h = Math.imul(h, 0x01000193) >>> 0;
	}
	return h;
}

/** The port a vault starts with: the same for the same seed (its id or name), always in PORT_RANGE. */
export function defaultPort(seed: string): number {
	const size = PORT_RANGE.last - PORT_RANGE.first + 1;
	return PORT_RANGE.first + (fnv1a(seed) % size);
}

/**
 * The ports to try in order: the stored one first if there is one (it may lie outside the range, if the
 * user's data.json says so), then from the seed's default port up through the range, wrapping round.
 */
export function portCandidates(stored: number | null, seed: string, count = 20): number[] {
	const size = PORT_RANGE.last - PORT_RANGE.first + 1;
	const start = defaultPort(seed) - PORT_RANGE.first;
	const ports = Array.from({ length: Math.min(count, size) }, (_, i) => PORT_RANGE.first + ((start + i) % size));
	return stored === null ? ports : [stored, ...ports.filter((p) => p !== stored)];
}
