import NextLink from "next/link";
import type { Person } from "@/lib/cms/cards";
import { toUrl } from "@/lib/cms/paths";
import { cn } from "@/lib/utils";
import { Cover } from "./cover";

// A post's authors: a small round picture (the author entry's cover) and the name, linking the author's
// page. Without a picture, the name alone.
export function People({ people, className }: { people: Person[]; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap gap-x-4 gap-y-2", className)}>
      {people.map((p) => (
        <li key={p.path ?? p.title} className="flex items-center gap-2">
          {p.image && (
            <Cover row={p.image} alt="" sizes="2rem" className="aspect-square size-7 rounded-full" />
          )}
          {p.path ? (
            <NextLink href={toUrl(p.path)} className="font-medium hover:text-signal">
              {p.title}
            </NextLink>
          ) : (
            <span className="font-medium">{p.title}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

// One author at the end of a post: picture, name and the author's description.
export function AuthorBox({ person, label }: { person: Person; label: string }) {
  return (
    <div className="flex gap-4 border-t pt-6">
      {person.image && (
        <Cover
          row={person.image}
          alt=""
          sizes="4rem"
          className="aspect-square size-14 shrink-0 rounded-full"
        />
      )}
      <div className="space-y-1">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="font-semibold">
          {person.path ? (
            <NextLink href={toUrl(person.path)} className="hover:text-signal">
              {person.title}
            </NextLink>
          ) : (
            person.title
          )}
        </p>
        {person.description && <p className="text-muted-foreground">{person.description}</p>}
      </div>
    </div>
  );
}
