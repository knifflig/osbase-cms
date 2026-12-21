// The component gallery at /_ui, in development only (src/app/app.tsx loads it behind
// import.meta.env.DEV, so production drops it and everything only it imports). It lists every module
// of src/components/ui (shadcn primitives) and src/components/reui (ReUI) with its exports, in the site's
// theme, and shows the primitives the site uses most. A module is loaded when its card is opened.
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Kbd } from '@/components/ui/kbd';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ThemeToggle } from '@/components/site/theme-toggle';

const modules = {
	...import.meta.glob('../components/ui/*.tsx'),
	...import.meta.glob('../components/reui/**/*.tsx'),
};

function ModuleCard({ path, load }: { path: string; load: () => Promise<unknown> }) {
	const [exports, setExports] = useState<string[] | null>(null);
	const name = path.replace('../components/', '');
	return (
		<li className="rounded-lg border p-3">
			<button type="button" className="text-start font-medium hover:text-signal" onClick={() => void load().then((m) => setExports(Object.keys(m as object)))}>
				{name}
			</button>
			{exports && <p className="mt-1 font-mono text-sm break-words text-muted-foreground">{exports.join(', ')}</p>}
		</li>
	);
}

export default function Gallery() {
	return (
		<div className="page-width grid gap-8 py-(--space-title)">
			<div className="flex items-center justify-between gap-4">
				<h1 className="text-3xl">Components</h1>
				<ThemeToggle />
			</div>
			<section className="grid gap-4">
				<h2 className="text-xl">Primitives</h2>
				<div className="flex flex-wrap items-center gap-3">
					<Button>Default</Button>
					<Button variant="outline">Outline</Button>
					<Button variant="secondary">Secondary</Button>
					<Button variant="ghost">Ghost</Button>
					<Button variant="destructive">Destructive</Button>
					<Button variant="link">Link</Button>
					<Badge>Badge</Badge>
					<Badge variant="outline">Outline</Badge>
					<Kbd>⌘K</Kbd>
				</div>
				<Input placeholder="Input" className="max-w-sm" />
				<Separator />
				<Tabs defaultValue="a">
					<TabsList>
						<TabsTrigger value="a">One</TabsTrigger>
						<TabsTrigger value="b">Two</TabsTrigger>
					</TabsList>
					<TabsContent value="a">First tab</TabsContent>
					<TabsContent value="b">Second tab</TabsContent>
				</Tabs>
				<Card className="max-w-sm">
					<CardHeader>
						<CardTitle>Card</CardTitle>
						<CardDescription>With a header and content</CardDescription>
					</CardHeader>
					<CardContent>
						<Skeleton className="h-4 w-full" />
					</CardContent>
				</Card>
			</section>
			<section className="grid gap-4">
				<h2 className="text-xl">Every module ({Object.keys(modules).length})</h2>
				<ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
					{Object.entries(modules).map(([path, load]) => (
						<ModuleCard key={path} path={path} load={load} />
					))}
				</ul>
			</section>
		</div>
	);
}
