// Evaluated in the vault window by scripts/release-check.sh (through dev-vault.mjs eval). Installs the
// plugin with BRAT exactly as a user would install a release, but answers BRAT's GitHub requests from
// the local release files. BRAT (pinned 2.2.0) reaches GitHub only through Obsidian's requestUrl, and
// Obsidian 1.15 carries every requestUrl call to its main process as the IPC message "request-url"
// (reply on a one-off channel with { status, headers, body: ArrayBuffer }). Plugins get the obsidian
// module from a map that is not reachable from outside, so the IPC send is swapped for this run, for
// GitHub URLs only, and restored afterwards.
// The placeholder in `const config` is replaced with { repo, version, id, dir, files } before evaluation.
(async () => {
	const config = __CONFIG__;
	const fs = require('fs');
	const path = require('path');
	const ipc = window.electron.ipcRenderer;
	const send = ipc.send;
	const requests = [];
	const unexpected = [];
	const api = `https://api.github.com/repos/${config.repo}`;
	const download = (name) => `https://github.com/${config.repo}/releases/download/${config.version}/${name}`;
	const release = {
		tag_name: config.version,
		name: config.version,
		draft: false,
		prerelease: false,
		published_at: new Date().toISOString(),
		assets: config.files.map((name, i) => ({ id: i + 1, name, browser_download_url: download(name), url: `${api}/releases/assets/${i + 1}` })),
	};
	const answer = (url) => {
		const bare = url.split('?')[0];
		if (bare === api) return [200, { full_name: config.repo, private: false }];
		if (bare === `${api}/releases`) return [200, [release]];
		if (bare === `${api}/releases/tags/${config.version}`) return [200, release];
		const asset = release.assets.find((a) => a.browser_download_url === bare || a.url === bare);
		if (asset) return [200, fs.readFileSync(path.join(config.dir, asset.name), 'utf8')];
		if (/raw\.githubusercontent\.com\/obsidianmd\/obsidian-releases/.test(url)) return [200, []];
		if (/(^|\.|\/)github(usercontent)?\.com/.test(url)) {
			unexpected.push(url);
			return [404, { message: 'Not Found' }];
		}
		return null; // anything else goes out as usual
	};
	ipc.send = function (channel, reply, options, ...rest) {
		const url = channel === 'request-url' && options && typeof options.url === 'string' ? options.url : null;
		const found = url ? answer(url) : null;
		if (!found) return send.call(this, channel, reply, options, ...rest);
		requests.push(url);
		const [status, body] = found;
		const text = typeof body === 'string' ? body : JSON.stringify(body);
		const type = typeof body === 'string' ? 'application/octet-stream' : 'application/json';
		const bytes = new TextEncoder().encode(text);
		const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
		setTimeout(() => ipc.emit(reply, {}, { status, headers: { 'content-type': type }, body: buffer }), 0);
	};
	try {
		for (let i = 0; i < 120 && !window.app?.plugins?.plugins?.['obsidian42-brat']?.betaPlugins; i++) await new Promise((r) => setTimeout(r, 250));
		const brat = app.plugins.plugins['obsidian42-brat'];
		if (!brat) throw new Error('BRAT is not loaded in the vault');
		const ok = await brat.betaPlugins.addPlugin(config.repo, false, false, false, config.version, false, true, '');
		for (let i = 0; i < 40 && !app.plugins.plugins[config.id]; i++) await new Promise((r) => setTimeout(r, 250));
		const pluginDir = path.join(app.vault.adapter.basePath, app.vault.configDir, 'plugins', config.id);
		const installed = (name) => (fs.existsSync(path.join(pluginDir, name)) ? fs.readFileSync(path.join(pluginDir, name), 'utf8') : null);
		return {
			added: Boolean(ok),
			swapped: requests.length > 0,
			requests,
			unexpected,
			loaded: Boolean(app.plugins.plugins[config.id]),
			version: app.plugins.manifests[config.id]?.version ?? null,
			// main.js and styles.css byte for byte; BRAT writes manifest.json again, so that one by content
			sameFiles: config.files.every((name) => {
				const local = fs.readFileSync(path.join(config.dir, name), 'utf8');
				const got = installed(name);
				if (got === null) return false;
				return name.endsWith('.json') ? JSON.stringify(JSON.parse(got)) === JSON.stringify(JSON.parse(local)) : got === local;
			}),
			frozen: (brat.settings.pluginSubListFrozenVersion ?? []).some((p) => p.repo === config.repo && p.version === config.version),
		};
	} finally {
		ipc.send = send;
	}
})()
