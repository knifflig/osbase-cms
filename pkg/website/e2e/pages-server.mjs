#!/usr/bin/env node
// A static server that answers like GitHub Pages serving a branch, for the tests of a published site
// (e2e/published.spec.ts): under each mount, a file as it is; `/x` from `x.html`; a folder from its
// index.html (after a redirect to `/x/` when the address lacks the slash); anything else with the
// mount's 404.html and status 404. node e2e/pages-server.mjs <port> /base/=<folder> [...]
// Own code: `vite preview` and `serve` answer unknown paths with index.html and status 200, which hides
// exactly what GitHub Pages does differently.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain' };

const isFile = (path) => existsSync(path) && statSync(path).isFile();

/** What the host answers for `pathname` under a mount at `base` serving `dir`. */
export function resolve(dir, base, pathname) {
	const inner = decodeURIComponent(pathname.slice(base.length));
	const path = normalize(join(dir, inner));
	if (!path.startsWith(normalize(dir))) return { status: 404, file: join(dir, '404.html') };
	if (isFile(path)) return { status: 200, file: path };
	if (!inner.endsWith('/') && isFile(`${path}.html`)) return { status: 200, file: `${path}.html` };
	if (isFile(join(path, 'index.html'))) return inner.endsWith('/') || inner === '' ? { status: 200, file: join(path, 'index.html') } : { status: 301, location: `${pathname}/` };
	return { status: 404, file: join(dir, '404.html') };
}

export function serve(port, mounts) {
	return createServer((req, res) => {
		const url = new URL(req.url ?? '/', 'http://localhost');
		const mount = mounts.find(([base]) => url.pathname.startsWith(base) || `${url.pathname}/` === base);
		if (!mount) return res.writeHead(404).end();
		const [base, dir] = mount;
		const answer = `${url.pathname}/` === base ? { status: 301, location: base } : resolve(dir, base, url.pathname);
		if (answer.location) return res.writeHead(answer.status, { Location: answer.location }).end();
		if (!isFile(answer.file)) return res.writeHead(answer.status).end();
		res.writeHead(answer.status, { 'Content-Type': TYPES[extname(answer.file)] ?? 'application/octet-stream', 'Cache-Control': 'max-age=600' });
		createReadStream(answer.file).pipe(res);
	}).listen(port);
}

if (process.argv[1]?.endsWith('pages-server.mjs')) {
	const [port, ...specs] = process.argv.slice(2);
	serve(Number(port), specs.map((s) => s.split('=')));
	process.stdout.write(`pages-server on ${port}\n`);
}
