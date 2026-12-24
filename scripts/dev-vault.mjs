#!/usr/bin/env node
// A session's development vault: a real Obsidian with SupaBase Jump, BRAT and this plugin (built from
// source), synced with the session's stack. scripts/session.sh seeds the folder from the pinned commit
// of the orphan branch mockups (Crumb & Co) and runs this script with the session's settings; nothing
// here reads git. Every value comes from the environment, so several sessions (worktrees) run side by
// side, each with its own folder, config dir, state and DevTools port:
//   DEV_VAULT_DIR   the vault folder (default ./mockups)
//   DEV_STATE_DIR   state, log and Obsidian's config dir (default ./.setup-state/vault)
//   DEV_PORT        Obsidian's DevTools port (default: the session's, else 9334)
//   DEV_CACHE_DIR   the downloads (Obsidian, plugins; default ./.obsidian-cache), shared by worktrees
//   JUMP_VAULT_ID   the SupaBase Jump vault id (default: the session's, .setup-state/session.json); with SUPABASE_URL, SUPABASE_ANON_KEY,
//                   SUPABASE_EMAIL and SUPABASE_PASSWORD it makes the vault sync
//   DEV_NO_SYNC=1   leaves SupaBase Jump unconfigured (scripts/session.sh without access to its stack)
//   DEV_PLUGIN=none leaves this plugin out (scripts/release-check.sh installs it through BRAT)
//   DEV_WEBSITE_DIST the website app's build to copy for phones (default ./pkg/website/dist; `website-dev`)
// Run `node scripts/dev-vault.mjs help`.
//
// Components (pinned below and in package.json):
//   - obsidian-launcher 3.5.0 (wdio-obsidian-service): downloads Obsidian into .obsidian-cache/,
//     installs plugins into the vault and builds the app's config dir (vault registered, plugins
//     trusted, CLI enabled). Nothing is installed on the machine itself.
//   - SupaBase Jump and BRAT from the community plugin list. Jump's own sync.wipeVault() purges a
//     session's vault on the server (`wipe`), so we never touch Jump's tables.
// Own code, because no component covers it: keeping the config dir between starts (the launcher
// makes a new one per launch, which would lose Jump's device id and stored password), seeding Jump's
// settings from the environment, and talking to exactly this instance through the Chrome DevTools
// Protocol (the Obsidian CLI talks to whichever Obsidian is running).
//
// Secrets: SUPABASE_ANON_KEY and SUPABASE_PASSWORD come from the environment (scripts/lib/env.sh) and
// are never printed. The password is written to Jump's data.json once; Jump moves it into Obsidian's
// secret storage on its first start and deletes it from the file.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OBSIDIAN_VERSION = process.env.OBSIDIAN_VERSION ?? '1.15.1';
const JUMP_VERSION = process.env.JUMP_VERSION ?? '1.2.5';
const BRAT_VERSION = process.env.BRAT_VERSION ?? '2.2.0';
const JUMP_ID = 'supabase-jump';
const BRAT_ID = 'obsidian42-brat';
const OUR_ID = 'osbase-cms';
// The complementary plugins of the CMS's features (src/core/features.ts), pinned, to check them in
// the dev vault. DEV_OPTIONAL_PLUGINS=0 leaves them out.
const OPTIONAL_PLUGINS = [
	{ id: 'pretty-properties', version: '2.3.8' },
	{ id: 'obsidian-front-matter-title-plugin', version: '4.5.0' },
	{ id: 'bases-cms', version: '0.5.15' },
	{ id: 'folder-notes', version: '1.8.29' },
];

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cacheDir = path.resolve(process.env.DEV_CACHE_DIR ?? path.join(root, '.obsidian-cache'));
const vault = path.resolve(process.env.DEV_VAULT_DIR ?? path.join(root, 'mockups'));
const state = path.resolve(process.env.DEV_STATE_DIR ?? path.join(root, '.setup-state', 'vault'));
const userData = path.join(state, 'obsidian-userdata');
const pidFile = path.join(state, 'obsidian.pid');
const logFile = path.join(state, 'obsidian.log');
const seededFile = path.join(state, 'jump-seeded');
// this checkout's session (scripts/session.sh) gives the defaults, so `node scripts/dev-vault.mjs status` just works
const sessionFile = process.env.DEV_SESSION_FILE ?? path.join(root, '.setup-state', 'session.json');
const session = fs.existsSync(sessionFile) ? JSON.parse(fs.readFileSync(sessionFile, 'utf8')) : {};
const port = Number(process.env.DEV_PORT ?? session.devtoolsPort ?? 9334);
const vaultId = process.env.JUMP_VAULT_ID ?? session.vaultId ?? '';
const jumpData = path.join(vault, '.obsidian', 'plugins', JUMP_ID, 'data.json');

const JUMP_ENV = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_EMAIL', 'SUPABASE_PASSWORD', 'JUMP_VAULT_ID', 'CODER_SESSION_TOKEN'];
const NEEDED_ENV = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_EMAIL', 'SUPABASE_PASSWORD', 'JUMP_VAULT_ID'];
const missingEnv = () => NEEDED_ENV.filter((name) => !process.env[name]);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const readJson = (file, fallback) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback);

async function launcher() {
	const { default: ObsidianLauncher } = await import('obsidian-launcher');
	return new ObsidianLauncher({ cacheDir, interactive: false });
}

function runningPid() {
	const pid = Number(fs.existsSync(pidFile) ? fs.readFileSync(pidFile, 'utf8') : 0);
	if (!pid) return 0;
	try {
		process.kill(pid, 0);
		return pid;
	} catch {
		return 0;
	}
}

// --- prepare: Obsidian in the cache, the vault with both plugins, Jump's settings, the config dir
async function prepare() {
	fs.mkdirSync(state, { recursive: true });
	fs.mkdirSync(vault, { recursive: true });
	const l = await launcher();
	const [appVersion, installerVersion] = await l.resolveVersion(OBSIDIAN_VERSION, OBSIDIAN_VERSION);
	const appPath = await l.downloadApp(appVersion);
	await l.downloadInstaller(installerVersion);

	const plugins = [
		{ id: JUMP_ID, version: JUMP_VERSION },
		{ id: BRAT_ID, version: BRAT_VERSION },
		...(process.env.DEV_OPTIONAL_PLUGINS === '0' ? [] : OPTIONAL_PLUGINS),
	];
	if (process.env.DEV_PLUGIN === 'none') fs.rmSync(path.join(vault, '.obsidian', 'plugins', OUR_ID, 'main.js'), { force: true });
	else if (fs.existsSync(path.join(root, 'main.js'))) plugins.push({ path: root });
	else console.log('main.js is not built yet: the vault gets no osBase CMS plugin (run `npm run build`, then setup again)');
	await l.setupVault({ vault, plugins });
	if (plugins.some((p) => p.path === root)) websiteDevReport();

	// a new config dir has no stored password, so Jump's settings must carry it once more
	const freshConfig = !fs.existsSync(path.join(userData, 'obsidian.json'));
	if (freshConfig) {
		const made = await l.setupConfigDir({ appVersion, installerVersion, appPath, vault });
		fs.rmSync(userData, { recursive: true, force: true });
		fs.cpSync(made, userData, { recursive: true });
		fs.rmSync(made, { recursive: true, force: true });
		fs.rmSync(seededFile, { force: true });
	}

	if (process.env.DEV_NO_SYNC === '1') {
		console.log('SupaBase Jump is not configured: the session has no access to its stack. The vault will not sync.');
		return;
	}
	const missing = missingEnv();
	if (missing.length > 0) {
		console.log(`SupaBase Jump is not configured: ${missing.join(', ')} not set (see .env.example). The vault will not sync.`);
		return;
	}
	// seeded once per vault id: a new id (a new session in the same folder) seeds again
	if ((fs.existsSync(seededFile) ? fs.readFileSync(seededFile, 'utf8') : '') !== vaultId) {
		const settings = readJson(jumpData, {});
		delete settings.passwordSecret;
		Object.assign(settings, {
			supabaseUrl: process.env.SUPABASE_URL,
			supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
			email: process.env.SUPABASE_EMAIL,
			password: process.env.SUPABASE_PASSWORD,
			vaultId,
			deviceName: process.env.JUMP_DEVICE_NAME ?? `dev-${vaultId}`,
			syncOnStartup: true,
			syncConfigFolder: true, // "Sync settings, themes and plugins": .obsidian syncs too (Jump never uploads its own data.json)
			liveEditing: false,
		});
		fs.writeFileSync(jumpData, JSON.stringify(settings, null, '\t'), { mode: 0o600 });
		fs.chmodSync(jumpData, 0o600);
		fs.writeFileSync(seededFile, vaultId);
		// a running Obsidian keeps Jump's old settings: the caller restarts it (scripts/session.sh)
		fs.writeFileSync(path.join(state, 'jump-restart'), vaultId);
	}
}

// --- website-dev: the website app's build for a phone. A development build of the plugin on mobile
// reads it from its folder's website-dev/ (SupaBase Jump syncs it with the config folder) and copies
// it into the app's cache (src/features/website/build.ts); a release build never reads it. Copied
// whole each time (to website-dev.new, then renamed over the old copy), without source maps and
// config.example*: they are big and the preview doesn't need them.
const websiteDist = path.resolve(process.env.DEV_WEBSITE_DIST ?? path.join(root, 'pkg', 'website', 'dist'));
const websiteDevDir = path.join(vault, '.obsidian', 'plugins', OUR_ID, 'website-dev');

/** Copies the build; returns how many files, or null when there is no build to copy. */
function websiteDev() {
	if (!fs.existsSync(path.join(websiteDist, 'index.html'))) return null;
	const next = `${websiteDevDir}.new`;
	fs.rmSync(next, { recursive: true, force: true });
	let count = 0;
	fs.cpSync(websiteDist, next, {
		recursive: true,
		filter: (src) => {
			const name = path.basename(src);
			if (fs.statSync(src).isDirectory()) return true;
			if (name.endsWith('.map') || name.startsWith('config.example')) return false;
			count++;
			return true;
		},
	});
	fs.rmSync(websiteDevDir, { recursive: true, force: true });
	fs.renameSync(next, websiteDevDir);
	return count;
}

function websiteDevReport() {
	const count = websiteDev();
	if (count === null) console.log(`no website build in ${websiteDist}: phones get no development website (cd pkg/website && npm run build, then prepare again)`);
	else console.log(`the website for phones: ${count} files in ${path.relative(vault, websiteDevDir)}`);
}

// --- start / stop
async function start() {
	if (runningPid()) return;
	const l = await launcher();
	const binary = await l.downloadInstaller(OBSIDIAN_VERSION);
	for (const name of ['SingletonLock', 'SingletonSocket', 'SingletonCookie']) {
		fs.rmSync(path.join(userData, name), { force: true }); // left by a killed instance; Obsidian would exit silently
	}
	const args = [`--user-data-dir=${userData}`, '--tag=obsidian-launcher', `--remote-debugging-port=${port}`, '--remote-debugging-address=127.0.0.1'];
	const env = { ...process.env };
	for (const name of JUMP_ENV) delete env[name]; // the app has no use for them
	if (process.platform === 'linux') {
		// root in a container has no usable Chromium sandbox; no GPU; no keyring for the secret storage
		args.push('--no-sandbox', '--disable-gpu', '--password-store=basic');
		if (!env.DISPLAY) {
			env.DISPLAY = ':99';
			const xvfb = spawn('Xvfb', [':99', '-screen', '0', '1280x1024x24', '-nolisten', 'tcp'], { detached: true, stdio: 'ignore' });
			xvfb.on('error', () => console.log('Xvfb is not installed: Obsidian cannot start without a display'));
			xvfb.unref();
			await sleep(1000);
		}
	}
	fs.mkdirSync(state, { recursive: true });
	const log = fs.openSync(logFile, 'a');
	const proc = spawn(binary, args, { detached: true, stdio: ['ignore', log, log], env });
	proc.unref();
	fs.writeFileSync(pidFile, String(proc.pid));
	await page(30000);
}

async function stop() {
	const pid = runningPid();
	if (pid) {
		process.kill(pid);
		// wait until it is gone, so its folders can be removed (it writes its state on the way out)
		for (let i = 0; i < 40 && runningPid(); i++) await sleep(250);
		if (runningPid()) process.kill(pid, 'SIGKILL');
		await sleep(250);
	}
	fs.rmSync(pidFile, { force: true });
}

// --- talking to the instance: evaluate JavaScript in the vault window (Chrome DevTools Protocol)
async function page(timeoutMs = 5000) {
	const until = Date.now() + timeoutMs;
	for (;;) {
		try {
			const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
			const target = targets.find((t) => t.type === 'page' && t.url.startsWith('app://obsidian.md'));
			if (target) return target.webSocketDebuggerUrl;
		} catch {
			// not listening yet
		}
		if (Date.now() > until) throw new Error(`Obsidian is not reachable on port ${port}. Start it with: node scripts/dev-vault.mjs start`);
		await sleep(500);
	}
}

async function evaluate(expression) {
	const socket = new WebSocket(await page());
	await new Promise((resolve, reject) => {
		socket.onopen = resolve;
		socket.onerror = () => reject(new Error('cannot connect to Obsidian'));
	});
	try {
		return await new Promise((resolve, reject) => {
			socket.onmessage = (event) => {
				const message = JSON.parse(event.data);
				if (message.id !== 1) return;
				const details = message.result?.exceptionDetails;
				if (message.error || details) reject(new Error(message.error?.message ?? details.exception?.description ?? details.text));
				else resolve(message.result.result.value);
			};
			socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
		});
	} finally {
		socket.close();
	}
}

const STATUS = `(() => {
	const plugins = app.plugins;
	const jump = plugins?.plugins?.['${JUMP_ID}'];
	return {
		vault: app.vault.getName(),
		files: app.vault.getFiles().length,
		pluginsEnabled: plugins?.enabledPlugins ? [...plugins.enabledPlugins] : [],
		cms: Boolean(plugins?.plugins?.['${OUR_ID}']),
		jump: jump ? { state: jump.connection?.state ?? null, setUp: Boolean(jump.isSetUp), busy: Boolean(jump.sync?.busy), status: typeof jump.statusText === 'function' ? jump.statusText() : null } : null,
	};
})()`;

async function status() {
	if (!runningPid()) return { running: false };
	return { running: true, ...(await evaluate(STATUS)) };
}

async function waitOnline(timeoutMs = Number(process.env.DEV_WAIT_SECONDS ?? 90) * 1000) {
	const until = Date.now() + timeoutMs;
	let last;
	let reconnected = false;
	while (Date.now() < until) {
		last = await status().catch((error) => ({ error: error.message }));
		// an error from an earlier start (e.g. the user did not exist yet): sign in again, once
		if (last.jump?.state === 'error' && !reconnected) {
			reconnected = true;
			await evaluate(`app.commands.executeCommandById('${JUMP_ID}:reconnect')`).catch(() => undefined);
		}
		if (last.jump?.state === 'online' && last.jump.setUp && !last.jump.busy) return last;
		await sleep(1000);
	}
	throw new Error(`SupaBase Jump did not get online and synced in ${timeoutMs / 1000} s: ${JSON.stringify(last)}`);
}

async function sync() {
	await evaluate(`app.commands.executeCommandById('${JUMP_ID}:force-sync')`);
	await sleep(1500);
	return waitOnline();
}

// Purges the session's vault on the server with SupaBase Jump's own code (the "Start over" action
// without its re-upload): attachments in storage, version history and the vault's rows. Jump's
// services stop first, so nothing uploads again; the caller stops Obsidian and removes the folder.
// Jump's wipe, as evaluated in the vault window (`wipe-script` prints it, for the offline test)
function wipeScript() {
	return `(async () => {
		// right after start the window exists before Obsidian's app and its plugins do: wait up to 60 s
		const loaded = () => typeof app === 'object' && app.plugins?.plugins?.['${JUMP_ID}'];
		for (let i = 0; i < 120 && !loaded(); i++) await new Promise((r) => setTimeout(r, 500));
		if (typeof app !== 'object') throw new Error('Obsidian did not load');
		const jump = app.plugins.plugins['${JUMP_ID}'];
		if (!jump) throw new Error('SupaBase Jump is not loaded');
		if (jump.settings.vaultId !== ${JSON.stringify(vaultId)}) throw new Error('the running vault syncs another vault id');
		for (let i = 0; i < 60 && !jump.connection?.ready; i++) await new Promise((r) => setTimeout(r, 500));
		if (!jump.connection?.ready) throw new Error('SupaBase Jump is not connected');
		jump.stopServices();
		return jump.sync.wipeVault();
	})()`;
}

async function wipe() {
	return evaluate(wipeScript());
}

// after a rebuild: `prepare` copies the new main.js into the vault, this loads it
// --- reseeding a syncing vault: the new seed goes in through Obsidian, so SupaBase Jump records
// each removed file as deleted (its `deleted` rows) and the owner's other devices delete their copies.
// Jump's wipe would drop those rows too, and devices that still hold an old file upload it again.

/** Every file below `dir`, as vault paths ('/'), sorted. */
function filesBelow(dir, prefix = '') {
	if (!fs.existsSync(dir)) return [];
	return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
		const rel = prefix === '' ? e.name : `${prefix}/${e.name}`;
		return e.isDirectory() ? filesBelow(path.join(dir, e.name), rel) : e.isFile() ? [rel] : [];
	}).sort();
}

/**
 * What turns the vault into the seed in `seedDir`: `remove` the vault's notes and attachments the seed
 * lacks (never the config folder: Obsidian, the plugins and `prepare` keep their own files there),
 * `write` the seed's files that are missing or differ, and `folders` the vault's folders outside the
 * config folder the seed lacks (removed once empty, deepest first).
 */
function seedDiff(seedDir) {
	const seed = new Set(filesBelow(seedDir));
	const local = filesBelow(vault);
	const inConfig = (p) => p === '.obsidian' || p.startsWith('.obsidian/');
	const remove = local.filter((p) => !inConfig(p) && !seed.has(p));
	const write = [...seed].filter((p) => {
		const mine = path.join(vault, p);
		return !fs.existsSync(mine) || !fs.readFileSync(mine).equals(fs.readFileSync(path.join(seedDir, p)));
	});
	const seedFolders = new Set([...seed].flatMap((p) => p.split('/').slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join('/'))));
	const folders = [...new Set(remove.flatMap((p) => p.split('/').slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join('/'))))]
		.filter((f) => !seedFolders.has(f))
		.sort((a, b) => b.split('/').length - a.split('/').length || a.localeCompare(b));
	return { remove, write, folders };
}

async function applySeed(seedDir) {
	if (!seedDir || !fs.existsSync(seedDir)) throw new Error('apply-seed needs the folder of the extracted seed');
	const diff = seedDiff(seedDir);
	await evaluate(`(async () => {
		for (let i = 0; i < 120 && typeof app !== 'object'; i++) await new Promise((r) => setTimeout(r, 500));
		for (const p of ${JSON.stringify(diff.remove)}) {
			const f = app.vault.getAbstractFileByPath(p);
			if (f) await app.vault.delete(f, true);
		}
		for (const p of ${JSON.stringify(diff.folders)}) {
			const f = app.vault.getAbstractFileByPath(p);
			if (f && f.children?.length === 0) await app.vault.delete(f, true);
		}
	})()`);
	// writes in batches of about 2 MB: notes and attachments through the vault (so Jump syncs them),
	// config files through the adapter (Jump's config sync picks them up)
	let batch = [];
	let size = 0;
	const flush = async () => {
		if (batch.length === 0) return;
		await evaluate(`(async () => {
			const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer;
			for (const [p, b64] of ${JSON.stringify(batch)}) {
				const data = bytes(b64);
				if (p.startsWith('.obsidian/')) {
					const dir = p.split('/').slice(0, -1).join('/');
					if (!(await app.vault.adapter.exists(dir))) await app.vault.adapter.mkdir(dir);
					await app.vault.adapter.writeBinary(p, data);
					continue;
				}
				const f = app.vault.getAbstractFileByPath(p);
				if (f) { await app.vault.modifyBinary(f, data); continue; }
				const parts = p.split('/').slice(0, -1);
				for (let i = 1; i <= parts.length; i++) {
					const dir = parts.slice(0, i).join('/');
					if (!app.vault.getAbstractFileByPath(dir)) await app.vault.createFolder(dir);
				}
				await app.vault.createBinary(p, data);
			}
		})()`);
		batch = [];
		size = 0;
	};
	for (const p of diff.write) {
		const b64 = fs.readFileSync(path.join(seedDir, p)).toString('base64');
		batch.push([p, b64]);
		size += b64.length;
		if (size > 2_000_000) await flush();
	}
	await flush();
	// Jump queues each deletion and drops the path from its sync state once the server has it: wait for
	// that, so a restart cannot leave a removed file live on the server (after a restart Jump's own
	// guard holds back many deletions at once and asks first)
	const pending = await evaluate(`(async () => {
		const sync = app.plugins.plugins['${JUMP_ID}']?.sync;
		if (!sync?.state?.paths) return ['SupaBase Jump has no sync state'];
		const removed = new Set(${JSON.stringify(diff.remove)});
		let left = [];
		for (let i = 0; i < 240; i++) {
			const known = new Set(sync.state.paths());
			left = [...removed].filter((p) => known.has(p));
			if (left.length === 0) break;
			await new Promise((r) => setTimeout(r, 500));
		}
		return left;
	})()`);
	if (pending.length > 0) throw new Error(`SupaBase Jump did not send these deletions in 2 minutes: ${pending.join(', ')}`);
	await sleep(3000);
	await waitOnline();
	return { removed: diff.remove.length, written: diff.write.length, folders: diff.folders.length };
}

async function reloadPlugin() {
	return evaluate(`(async () => { await app.plugins.disablePlugin('${OUR_ID}'); await app.plugins.enablePlugin('${OUR_ID}'); return Boolean(app.plugins.plugins['${OUR_ID}']); })()`);
}

async function cliPath() {
	const binary = await (await launcher()).downloadInstaller(OBSIDIAN_VERSION);
	return path.join(path.dirname(binary), 'obsidian-cli');
}

const commands = {
	prepare,
	start,
	stop,
	restart: async () => {
		await stop();
		await sleep(1500);
		await start();
	},
	status: async () => console.log(JSON.stringify(await status(), null, 2)),
	'wait-online': async () => console.log(JSON.stringify(await waitOnline(), null, 2)),
	sync: async () => console.log(JSON.stringify(await sync(), null, 2)),
	'reload-plugin': async () => console.log(`${OUR_ID} loaded: ${await reloadPlugin()}`),
	'website-dev': async () => {
		websiteDevReport();
		if (!fs.existsSync(websiteDevDir)) process.exitCode = 1;
	},
	running: async () => {
		process.exitCode = runningPid() ? 0 : 1;
	},
	eval: async (code) => console.log(JSON.stringify(await evaluate(code), null, 2)),
	'cli-path': async () => console.log(await cliPath()),
	// where this vault lives (for scripts and tests; no secrets)
	paths: async () => console.log(JSON.stringify({ folder: vault, userData, state, port, vaultId })),
	'wipe-script': async () => console.log(wipeScript()),
	'seed-diff': async (seedDir) => console.log(JSON.stringify(seedDiff(seedDir))),
	'apply-seed': async (seedDir) => {
		const r = await applySeed(seedDir);
		console.log(`seed applied through Obsidian: ${r.removed} files removed, ${r.written} written, ${r.folders} folders removed`);
	},
	wipe: async () => {
		if (!vaultId) throw new Error('JUMP_VAULT_ID is not set: nothing to wipe');
		console.log(`removed ${await wipe()} files of vault ${vaultId} from the server`);
	},
	configured: async () => {
		process.exitCode = missingEnv().length === 0 ? 0 : 1;
	},
	help: async () =>
		console.log(`usage: [DEV_VAULT_DIR=… DEV_STATE_DIR=… DEV_PORT=… JUMP_VAULT_ID=…] node scripts/dev-vault.mjs <command>
  prepare       download Obsidian ${OBSIDIAN_VERSION}, set up ${vault} with SupaBase Jump ${JUMP_VERSION}, BRAT ${BRAT_VERSION} and this plugin
  start | stop | restart
  status        JSON: running, vault, enabled plugins, SupaBase Jump's state
  wait-online   wait until SupaBase Jump is online and has synced
  sync          run "Sync now" and wait for it
  reload-plugin load this plugin's new build (after prepare)
  website-dev   copy the website app's build (pkg/website/dist) into the plugin's website-dev/ for phones (prepare does it too)
  eval <js>     evaluate JavaScript in the vault window, print the result as JSON
  cli-path      path of the Obsidian CLI bundled with the downloaded app
  wipe          purge this vault id on the server (SupaBase Jump's own wipe; Obsidian must run)
  apply-seed <dir>  turn the running vault into the extracted seed in <dir> through Obsidian, so removals sync as deletions
  paths         JSON: this vault's folder, config dir, state dir, DevTools port and vault id`),
};

const [name = 'help', ...rest] = process.argv.slice(2);
const command = commands[name];
if (!command) {
	console.error(`unknown command: ${name}`);
	process.exit(2);
}
try {
	await command(...rest);
} catch (error) {
	console.error(error.message);
	process.exit(1);
}
