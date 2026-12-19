/** SQL the user runs once per vault, after the setup SQL, to make a synced vault a CMS site. */

function literal(value: string): string {
	return `'${value.replace(/'/g, "''")}'`;
}

export function registerSiteSql(vaultId: string, contentRoot: string): string {
	return `select cms.register_site(${literal(vaultId)}, ${literal(contentRoot)});\n`;
}
