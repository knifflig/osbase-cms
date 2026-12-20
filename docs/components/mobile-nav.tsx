"use client";

import { MenuIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

type Labels = { open: string; close: string; title: string };

// The header's navigation on small screens: a sheet from the inline end (right in LTR, left in RTL).
// The links inside are server-rendered and passed in as children; following one closes the sheet.
export function MobileNav({
  labels,
  dir,
  children,
}: {
  labels: Labels;
  dir: "ltr" | "rtl";
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="ghost" size="icon" />}>
        <MenuIcon aria-hidden="true" />
        <span className="sr-only">{labels.open}</span>
      </SheetTrigger>
      <SheetContent side={dir === "rtl" ? "left" : "right"} closeLabel={labels.close}>
        <SheetHeader>
          <SheetTitle>{labels.title}</SheetTitle>
        </SheetHeader>
        <div
          className="flex flex-col gap-6 px-4"
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("a")) setOpen(false);
          }}
        >
          {children}
        </div>
      </SheetContent>
    </Sheet>
  );
}
