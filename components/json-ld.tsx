import type { Thing, WithContext } from "schema-dts";

// Structured data (schema.org) as JSON-LD, escaped as the Next.js JSON-LD guide recommends so content
// can never close the script tag.
export function JsonLd<T extends Thing>({ data }: { data: WithContext<T> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
