/**
 * The local web server for the website preview (desktop only): Node's `http` on 127.0.0.1, serving
 * one folder like a static host (src/core/website/files.ts: types, SPA fallback, no path outside the
 * folder). Checked and not used: Obsidian's `app://` resource URLs (Web viewer shows a blank page for
 * them, spike 0b), a `file://` URL (no origin for the sign-in, no deep links) and a server library
 * (serve-handler, sirv: a dependency for ~100 lines, and the traversal rules would still need tests).
 *
 * Node's modules come from ./node.ts (desktop only); their few calls are typed here. The server answers only GET and HEAD, only for its own host name (no
 * DNS rebinding), and listens on 127.0.0.1 only.
 */
import { WebsiteServerError } from '../core/errors';
import { answerFor, INDEX, mimeOf, safeRelative } from '../core/website/files';
import { type AppConfig, LOCAL_HOST } from '../core/website/url';
import { logger } from '../log/logger';
import { errorData } from '../log/record';
import { nodeModule } from './node';

const log = logger('website');

interface IncomingMessage {
	method?: string;
	url?: string;
	headers: Record<string, string | string[] | undefined>;
}
interface ServerResponse {
	writeHead(status: number, headers: Record<string, string | number>): void;
	end(body?: Uint8Array | string): void;
}
interface HttpServer {
	listen(port: number, host: string): void;
	once(event: 'listening' | 'error', cb: (e?: Error & { code?: string }) => void): void;
	on(event: 'error', cb: (e: Error & { code?: string }) => void): void;
	removeAllListeners(event: string): void;
	close(cb: () => void): void;
	closeAllConnections?: () => void;
}
interface NodeHttp {
	createServer(handler: (req: IncomingMessage, res: ServerResponse) => void): HttpServer;
}
interface NodeFs {
	promises: { readFile(path: string): Promise<Uint8Array>; stat(path: string): Promise<{ isFile(): boolean }> };
	existsSync(path: string): boolean;
}
interface NodePath {
	join(...parts: string[]): string;
	resolve(...parts: string[]): string;
	sep: string;
}

/** The folders the local servers of this Obsidian serve right now (pruning leaves them). */
const serving = new Set<string>();

export function servedRoots(): ReadonlySet<string> {
	return serving;
}

export interface WebsiteServer {
	readonly port: number;
	readonly root: string;
	close(): Promise<void>;
}

/** Whether a folder on disk holds a website build (its index.html). */
export function isBuildFolder(dir: string): boolean {
	const fs = nodeModule<NodeFs>('fs');
	const path = nodeModule<NodePath>('path');
	return fs.existsSync(path.join(dir, INDEX));
}

/** Answers one request from the folder `root` (absolute, resolved). */
/** What GET /config.json answers: the app's configuration (null: not known yet, 404). */
export type ConfigSource = () => AppConfig | null;

/** The path the app reads its configuration from when the URL has no `#cms=` fragment (the web app's src/boot/launch.ts, branch webapp). */
export const CONFIG_PATH = '/config.json';

async function handle(fs: NodeFs, path: NodePath, root: string, port: number, config: ConfigSource, req: IncomingMessage, res: ServerResponse): Promise<void> {
	const send = (status: number, type: string, body: Uint8Array | string, extra: Record<string, string> = {}) => {
		const bytes = typeof body === 'string' ? new TextEncoder().encode(body) : body;
		res.writeHead(status, { 'Content-Type': type, 'Content-Length': bytes.byteLength, 'X-Content-Type-Options': 'nosniff', ...extra });
		res.end(req.method === 'HEAD' ? undefined : bytes);
	};
	const host = String(req.headers['host'] ?? '');
	if (host !== `${LOCAL_HOST}:${port}` && host !== `localhost:${port}`) return send(403, 'text/plain; charset=utf-8', 'Forbidden');
	if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'text/plain; charset=utf-8', 'Method not allowed', { Allow: 'GET, HEAD' });
	let pathname: string;
	try {
		pathname = new URL(req.url ?? '/', `http://${LOCAL_HOST}`).pathname;
	} catch {
		// a request line no URL parser takes: nothing to serve
		return send(400, 'text/plain; charset=utf-8', 'Bad request');
	}
	// the configuration the first URL's fragment carries, also for a return without it (a sign-in link's
	// ?code= lands on the site without the fragment); never a config.json of the build in its place
	if (pathname === CONFIG_PATH) {
		const c = config();
		return c === null ? send(404, 'text/plain; charset=utf-8', 'Not found') : send(200, 'application/json; charset=utf-8', JSON.stringify(c), { 'Cache-Control': 'no-store' });
	}
	const rel = safeRelative(pathname);
	const file = rel === null || rel === '' ? null : path.resolve(root, rel);
	// the core rules keep paths inside; resolving again guards against a rule missed
	const inside = file !== null && file.startsWith(root + path.sep);
	const exists = inside && (await fs.promises.stat(file).then((s) => s.isFile(), () => false));
	const answer = answerFor(pathname, () => exists);
	if (answer.kind === 'not-found') return send(404, 'text/plain; charset=utf-8', 'Not found');
	const target = answer.kind === 'file' && file !== null ? file : path.join(root, INDEX);
	const body = await fs.promises.readFile(target);
	// hashed assets never change; the page and the rest are checked on every load
	const cache = answer.kind === 'file' && /^assets\//.test(answer.path) ? 'public, max-age=31536000, immutable' : 'no-cache';
	send(200, mimeOf(target), body, { 'Cache-Control': cache });
}

function listen(server: HttpServer, port: number): Promise<boolean> {
	return new Promise((resolve, reject) => {
		server.once('listening', () => {
			server.removeAllListeners('error');
			// an error once it runs (e.g. a broken connection at the socket level): logged, never thrown
			server.on('error', (e) => log.warning('The website server reported an error: {reason}', { reason: e.message, code: e.code ?? null, error: errorData(e) }));
			resolve(true);
		});
		server.once('error', (e) => {
			server.removeAllListeners('listening');
			if (e?.code === 'EADDRINUSE' || e?.code === 'EACCES') resolve(false);
			else reject(e ?? new Error('listen failed'));
		});
		server.listen(port, LOCAL_HOST);
	});
}

/**
 * Serves the folder `root` on the first free port of `ports`, and `config` at /config.json. Throws WebsiteSetupError('node-only') off
 * the desktop app, WebsiteServerError when no port can be used.
 */
export async function startWebsiteServer(root: string, ports: readonly number[], config: ConfigSource = () => null): Promise<WebsiteServer> {
	const http = nodeModule<NodeHttp>('http');
	const fs = nodeModule<NodeFs>('fs');
	const path = nodeModule<NodePath>('path');
	const dir = path.resolve(root);
	let port = 0;
	const server = http.createServer((req, res) => {
		handle(fs, path, dir, port, config, req, res).catch(() => {
			// a file that vanished or can't be read mid-request: the page asks again
			res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
			res.end('Internal error');
		});
	});
	const list = `${ports[0] ?? ''}–${ports[ports.length - 1] ?? ''}`;
	for (const p of ports) {
		let ok: boolean;
		try {
			ok = await listen(server, p);
		} catch (e) {
			throw new WebsiteServerError(list, e);
		}
		if (ok) {
			port = p;
			serving.add(dir);
			return {
				port,
				root: dir,
				close: () =>
					new Promise<void>((resolve) => {
						serving.delete(dir);
						server.close(() => resolve());
						server.closeAllConnections?.();
					}),
			};
		}
	}
	throw new WebsiteServerError(list);
}
