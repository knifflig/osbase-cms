// The global JSX namespace hast-util-to-jsx-runtime types its result with (its readme: "register a global
// JSX namespace"). React 19's types have only React.JSX, so without this toJsxRuntime() returns an
// unresolved type (src/components/site/code-block.tsx).
import type { JSX as Jsx } from 'react/jsx-runtime';

declare global {
	namespace JSX {
		type ElementClass = Jsx.ElementClass;
		type Element = Jsx.Element;
		type IntrinsicElements = Jsx.IntrinsicElements;
	}
}
