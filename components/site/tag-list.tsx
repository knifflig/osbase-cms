import { Badge } from "@/components/ui/badge";

// An entry's tags as badges. Tags have no pages of their own (the CMS has none), so they are not links.
export function TagList({ tags, label }: { tags: string[]; label: string }) {
  if (!tags.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="sr-only">{label}:</span>
      <ul className="flex flex-wrap gap-2">
        {tags.map((tag) => (
          <li key={tag}>
            <Badge variant="secondary">#{tag}</Badge>
          </li>
        ))}
      </ul>
    </div>
  );
}
