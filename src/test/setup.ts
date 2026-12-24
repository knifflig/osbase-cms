// Every test document has index.html's <base href="/">: addresses are relative to it. (Tests of the build
// scripts run in Node, without a document.)
if (typeof document !== 'undefined') {
	const base = document.createElement('base');
	base.href = '/';
	document.head.prepend(base);
}
