/**
 * The local web server for the website preview (desktop only): Node's `http` on 127.0.0.1, serving
 * one folder like a static host (src/core/website/files.ts: types, SPA fallback, no path outside the
 * folder). Checked and not used: Obsidian's `app://` resource URLs (Web viewer shows a blank page for
 * them, spike 0b), a `file://` URL (no origin for the sign-in, no deep links) and a server library
 * (serve-handler, sirv: a dependency for ~100 lines, and the traversal rules would still need tests).
 *
 * Node's modules exist only in the desktop app, so they are loaded with `window.require` behind
 * `Platform.isDesktopApp` (the plugin is not desktop-only); their few calls are typed here, as
 * tsconfig has no Node types. The server answers only GET and HEAD, only for its own host name (no
 * DNS rebinding), and listens on 127.0.0.1 only.
 */
import { Platform } from 'obsidian';
import { WebsiteServerError, WebsiteSetupError } from '../core/errors';
import { answerFor, INDEX, mimeOf, safeRelative } from '../core/website/files';
import { LOCAL_HOST } from '../core/website/url';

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

function nodeModule<T>(id: string): T {
	const req = (window as unknown as { require?: (id: string) => unknown }).require;
	if (!Platform.isDesktopApp || typeof req !== 'function') throw new WebsiteSetupError('mobile');
	return req(id) as T;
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
async function handle(fs: NodeFs, path: NodePath, root: string, port: number, req: IncomingMessage, res: ServerResponse): Promise<void> {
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
 * Serves the folder `root` on the first free port of `ports`. Throws WebsiteSetupError('mobile') off
 * the desktop app, WebsiteServerError when no port can be used.
 */
export async function startWebsiteServer(root: string, ports: readonly number[]): Promise<WebsiteServer> {
	const http = nodeModule<NodeHttp>('http');
	const fs = nodeModule<NodeFs>('fs');
	const path = nodeModule<NodePath>('path');
	const dir = path.resolve(root);
	let port = 0;
	const server = http.createServer((req, res) => {
		handle(fs, path, dir, port, req, res).catch(() => {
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
			return {
				port,
				root: dir,
				close: () =>
					new Promise<void>((resolve) => {
						server.close(() => resolve());
						server.closeAllConnections?.();
					}),
			};
		}
	}
	throw new WebsiteServerError(list);
}
