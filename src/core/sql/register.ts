/** SQL the user runs once per vault, after the setup SQL, to make a synced vault a CMS site. */

function literal(value: string): string {
	return `'${value.replace(/'/g, "''")}'`;
}

/** The site reads its settings from this plugin's synced data.json, so only the vault id is needed. */
export function registerSiteSql(vaultId: string): string {
	return `select cms.register_site(${literal(vaultId)});\n`;
}
