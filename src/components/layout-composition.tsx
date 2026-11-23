import { cn } from "cn";
import { Slot } from "radix-ui";
import type { ReactNode } from "react";

export function PageFrame({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-4xl flex-col gap-8 px-4 py-6 sm:px-6 sm:py-8">
      {children}
    </div>
  );
}

export function SearchSurface({ active, children }: { active: boolean; children: ReactNode }) {
  return (
    <Slot.Root className={cn("flex min-w-0 flex-col gap-8", active ? "pt-0" : "pt-[24dvh]")}>
      {children}
    </Slot.Root>
  );
}

export function ContentStack({
  children,
  asChild = false,
}: {
  children: ReactNode;
  asChild?: boolean;
}) {
  const Component = asChild ? Slot.Root : "div";
  return <Component className="flex min-w-0 flex-col gap-6">{children}</Component>;
}

export function RepositoryMetadata({ children }: { children: ReactNode }) {
  return <Slot.Root className="flex flex-wrap items-center gap-x-3 gap-y-2">{children}</Slot.Root>;
}

export function SearchControls({ children }: { children: ReactNode }) {
  return (
    <div className="flex w-full items-center gap-2 [&>[data-slot=input-group]]:flex-1">
      {children}
    </div>
  );
}

export function ResultsHeading({ children, sort }: { children: ReactNode; sort: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-wrap items-start justify-between gap-4">
      <div className="min-w-0 flex-1 basis-64 space-y-2 [&>[data-slot=card-title]]:py-2 [&>[data-slot=card-title]]:leading-5">
        {children}
      </div>
      <div className="max-w-full shrink-0">{sort}</div>
    </div>
  );
}

export function RepositoryMetrics({ children }: { children: ReactNode }) {
  return (
    <Slot.Root className="grid grid-cols-2 gap-x-4 gap-y-3 border-y py-6 sm:grid-cols-4 [&>[data-slot=item]]:row-span-2 [&>[data-slot=item]]:grid [&>[data-slot=item]]:min-w-0 [&>[data-slot=item]]:grid-rows-subgrid [&>[data-slot=item]]:justify-items-center [&>[data-slot=item]]:gap-3 [&>[data-slot=item]]:p-0 [&_dt]:text-center [&_dt]:text-xs [&_dt]:text-muted-foreground [&_dd]:text-center [&_dd]:break-all [&_dd[data-value-state=available]]:text-2xl [&_dd[data-value-state=available]]:font-semibold [&_dd[data-value-state=available]]:tabular-nums">
      {children}
    </Slot.Root>
  );
}
