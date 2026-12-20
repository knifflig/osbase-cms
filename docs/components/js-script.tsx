// Marks <html class="js"> before the first paint, for what shows only with JavaScript (ShowMore,
// components/site/show-more.tsx). The colour scheme is restored by next-themes (components/theme-provider.tsx).
const script = `document.documentElement.classList.add("js")`;

export function JsScript() {
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
