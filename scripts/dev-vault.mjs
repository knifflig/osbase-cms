#!/usr/bin/env node
// The development vaults: a real Obsidian with SupaBase Jump and this plugin, synced with the
// development Supabase. Two vaults, each in its own Obsidian instance (config dir, state, DevTools
// port): ./vault (default; the project's own website and docs) and ./mockups (DEV_VAULT=mockups; the
// Crumb & Co example site for the user tour and the screenshots). Both are local, gitignored copies:
// `prepare` creates the folder and SupaBase Jump fills it from the development Supabase (Jump vault
// JUMP_VAULT_ID, or JUMP_VAULT_ID_MOCKUPS, default crumb-and-co). Nothing here reads git; the orphan
// branch mockups is only the seed for creating that Jump vault from scratch. Used by
// scripts/setup.sh; run `node scripts/dev-vault.mjs help`.
//
// Components (pinned below and in package.json):
//   - obsidian-launcher 3.5.0 (wdio-obsidian-service): downloads Obsidian into .obsidian-cache/,
//     installs plugins into the vault and builds the app's config dir (vault registered, plugins
//     trusted, CLI enabled). Nothing is installed on the machine itself.
//   - SupaBase Jump from the community plugin list.
// Own code, because no component covers it: keeping the config dir (.obsidian-userdata/) between
// starts (the launcher makes a new one per launch, which would lose Jump's device id and stored
// password), seeding Jump's settings from the environment, and talking to exactly this instance
// through the Chrome DevTools Protocol (the Obsidian CLI talks to whichever Obsidian is running,
// which on a developer's Mac is usually their own).
//
// Secrets: SUPABASE_ANON_KEY and JUMP_PASSWORD come from the environment (.env, loaded by
// setup.sh) and are never printed. The password is written to Jump's data.json once; Jump moves
// it into Obsidian's secret storage on its first start and deletes it from the file.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OBSIDIAN_VERSION = process.env.OBSIDIAN_VERSION ?? '1.15.1';
const JUMP_VERSION = process.env.JUMP_VERSION ?? '1.2.5';
const JUMP_ID = 'supabase-jump';
const OUR_ID = 'supabase-cms';
// The complementary plugins of the CMS's features (src/core/features.ts), pinned, to check them in
// the dev vault. DEV_OPTIONAL_PLUGINS=0 leaves them out.
const OPTIONAL_PLUGINS = [
	{ id: 'pretty-properties', version: '2.3.8' },
	{ id: 'obsidian-front-matter-title-plugin', version: '4.5.0' },
	{ id: 'bases-cms', version: '0.5.15' },
	{ id: 'folder-notes', version: '1.8.29' },
];

// Each vault: its folder, the suffix of its config dir and state, its DevTools port and the
// SupaBase Jump vault ID it syncs under (JUMP_VAULT_ID from .env for ./vault).
const VAULTS = {
	vault: { suffix: '', port: 9333, vaultId: () => process.env.JUMP_VAULT_ID },
	mockups: { suffix: '-mockups', port: 9334, vaultId: () => process.env.JUMP_VAULT_ID_MOCKUPS ?? 'crumb-and-co' },
};
const vaultName = process.env.DEV_VAULT ?? 'vault';
const chosen = VAULTS[vaultName];
if (!chosen) {
	console.error(`unknown DEV_VAULT: ${vaultName} (use ${Object.keys(VAULTS).join(' or ')})`);
	process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cacheDir = path.join(root, '.obsidian-cache');
const userData = path.join(root, `.obsidian-userdata${chosen.suffix}`);
const vault = path.join(root, vaultName);
const state = path.join(root, `.setup-state${chosen.suffix}`);
const pidFile = path.join(state, 'obsidian.pid');
const logFile = path.join(state, 'obsidian.log');
const seededFile = path.join(state, 'jump-seeded');
const port = Number(process.env.OBSIDIAN_DEBUG_PORT ?? chosen.port);
const jumpData = path.join(vault, '.obsidian', 'plugins', JUMP_ID, 'data.json');

const JUMP_ENV = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'JUMP_EMAIL', 'JUMP_PASSWORD', 'JUMP_VAULT_ID', 'JUMP_VAULT_ID_MOCKUPS'];
const NEEDED_ENV = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'JUMP_EMAIL', 'JUMP_PASSWORD'];
const missingEnv = () => [...NEEDED_ENV.filter((name) => !process.env[name]), ...(chosen.vaultId() ? [] : ['JUMP_VAULT_ID'])];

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

	const plugins = [{ id: JUMP_ID, version: JUMP_VERSION }, ...(process.env.DEV_OPTIONAL_PLUGINS === '0' ? [] : OPTIONAL_PLUGINS)];
	if (fs.existsSync(path.join(root, 'main.js'))) plugins.push({ path: root });
	else console.log('main.js is not built yet: the vault gets SupaBase Jump only (run `npm run build`, then setup again)');
	await l.setupVault({ vault, plugins });

	// a new config dir has no stored password, so Jump's settings must carry it once more
	const freshConfig = !fs.existsSync(path.join(userData, 'obsidian.json'));
	if (freshConfig) {
		const made = await l.setupConfigDir({ appVersion, installerVersion, appPath, vault });
		fs.rmSync(userData, { recursive: true, force: true });
		fs.cpSync(made, userData, { recursive: true });
		fs.rmSync(made, { recursive: true, force: true });
		fs.rmSync(seededFile, { force: true });
	}

	const missing = missingEnv();
	if (missing.length > 0) {
		console.log(`SupaBase Jump is not configured: ${missing.join(', ')} not set (see .env.example). The vault will not sync.`);
		return;
	}
	if (!fs.existsSync(seededFile)) {
		const settings = readJson(jumpData, {});
		delete settings.passwordSecret;
		Object.assign(settings, {
			supabaseUrl: process.env.SUPABASE_URL,
			supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
			email: process.env.JUMP_EMAIL,
			password: process.env.JUMP_PASSWORD,
			vaultId: chosen.vaultId(),
			deviceName: process.env.JUMP_DEVICE_NAME ?? `dev-${os.hostname().split('.')[0]}`,
			syncOnStartup: true,
			syncConfigFolder: true, // "Sync settings, themes and plugins": .obsidian syncs too (Jump never uploads its own data.json)
			liveEditing: false,
		});
		fs.writeFileSync(jumpData, JSON.stringify(settings, null, '\t'), { mode: 0o600 });
		fs.chmodSync(jumpData, 0o600);
		fs.writeFileSync(seededFile, new Date().toISOString());
	}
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

function stop() {
	const pid = runningPid();
	if (pid) process.kill(pid);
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

async function waitOnline(timeoutMs = 90000) {
	const until = Date.now() + timeoutMs;
	let last;
	while (Date.now() < until) {
		last = await status().catch((error) => ({ error: error.message }));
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

// after a rebuild: `prepare` copies the new main.js into the vault, this loads it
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
		stop();
		await sleep(1500);
		await start();
	},
	status: async () => console.log(JSON.stringify(await status(), null, 2)),
	'wait-online': async () => console.log(JSON.stringify(await waitOnline(), null, 2)),
	sync: async () => console.log(JSON.stringify(await sync(), null, 2)),
	'reload-plugin': async () => console.log(`${OUR_ID} loaded: ${await reloadPlugin()}`),
	running: async () => {
		process.exitCode = runningPid() ? 0 : 1;
	},
	eval: async (code) => console.log(JSON.stringify(await evaluate(code), null, 2)),
	'cli-path': async () => console.log(await cliPath()),
	// where this vault lives (for scripts and tests; no secrets)
	paths: async () => console.log(JSON.stringify({ vault: vaultName, folder: vault, userData, state, port })),
	configured: async () => {
		process.exitCode = missingEnv().length === 0 ? 0 : 1;
	},
	help: async () =>
		console.log(`usage: [DEV_VAULT=vault|mockups] node scripts/dev-vault.mjs <command>
  prepare       download Obsidian ${OBSIDIAN_VERSION}, set up ./${vaultName} with SupaBase Jump ${JUMP_VERSION} and this plugin
  start | stop | restart
  status        JSON: running, vault, enabled plugins, SupaBase Jump's state
  wait-online   wait until SupaBase Jump is online and has synced
  sync          run "Sync now" and wait for it
  reload-plugin load this plugin's new build (after prepare)
  eval <js>     evaluate JavaScript in the vault window, print the result as JSON
  cli-path      path of the Obsidian CLI bundled with the downloaded app
  paths         JSON: this vault's folder, config dir, state dir and DevTools port`),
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
