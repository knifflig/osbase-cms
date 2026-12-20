"use client";

import { MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

type Labels = { label: string; toDark: string; toLight: string };

const noop = () => () => {};

// Light or dark (ReUI "Button Theme Toggle", @reui/c-button-61, on next-themes): one icon button that
// switches to the other side. Sun and moon follow the page's side through the dark: variant, so the icon
// is right before hydration; the label names the next side once the side is known.
export function ThemeToggle({ labels }: { labels: Labels }) {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
  const dark = resolvedTheme === "dark";
  const label = mounted ? (dark ? labels.toLight : labels.toDark) : labels.label;
  const icon = "size-4 transition-all duration-300 motion-reduce:transition-none";
  return (
    <Button
      variant="outline"
      size="icon"
      className="relative"
      aria-label={label}
      title={label}
      onClick={() => setTheme(dark ? "light" : "dark")}
    >
      <SunIcon aria-hidden="true" className={`${icon} scale-100 rotate-0 dark:scale-0 dark:-rotate-90`} />
      <MoonIcon
        aria-hidden="true"
        className={`${icon} absolute scale-0 rotate-90 dark:scale-100 dark:rotate-0`}
      />
    </Button>
  );
}
