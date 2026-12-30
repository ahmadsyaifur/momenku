"use client";

import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export function PrimaryButton({ className, ...props }: ComponentProps<typeof Button>) {
  return (
    <Button
      className={cn(
        "accent-fill h-14 w-full rounded-2xl text-base font-semibold hover:brightness-105 [&_svg:not([class*='size-'])]:size-5",
        className,
      )}
      {...props}
    />
  );
}

export function SecondaryButton({ className, ...props }: ComponentProps<typeof Button>) {
  return (
    <Button
      variant="outline"
      className={cn(
        "h-14 w-full rounded-2xl text-base font-semibold text-primary dark:border-primary/40 dark:bg-primary/5 dark:hover:bg-primary/12 hover:text-primary [&_svg:not([class*='size-'])]:size-5",
        className,
      )}
      {...props}
    />
  );
}

export function Panel({
  open,
  onOpenChange,
  title,
  description,
  children,
  dismissible = true,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  dismissible?: boolean;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !dismissible) return;
        onOpenChange(next);
      }}
    >
      <DialogContent
        showCloseButton={dismissible}
        className="top-auto bottom-0 left-0 flex max-h-[88dvh] max-w-full translate-x-0 translate-y-0 flex-col gap-4 overflow-y-auto rounded-t-3xl rounded-b-none p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl sm:p-6 [&>[data-slot=dialog-close]]:top-4 [&>[data-slot=dialog-close]]:right-4 [&>[data-slot=dialog-close]]:size-10"
      >
        <DialogHeader className="gap-1.5 pr-10">
          <DialogTitle className="text-xl font-semibold">{title}</DialogTitle>
          {description && <DialogDescription className="text-[0.95rem]">{description}</DialogDescription>}
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function StepHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-5 md:mb-7">
      <h1 className="font-heading text-[2rem] leading-tight font-semibold tracking-tight md:text-4xl lg:text-[2.75rem]">
        {title}
      </h1>
      {children && <p className="mt-2 text-base text-muted-foreground md:text-lg">{children}</p>}
    </div>
  );
}

/** Bottom action area: pinned on phones and tablets, inline on desktop. */
export function Actions({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "sticky bottom-0 z-20 -mx-5 mt-auto flex flex-col gap-3 bg-gradient-to-t from-background from-75% to-transparent px-5 pt-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:static md:mx-0 md:mt-8 md:bg-none md:px-0 md:pt-0 md:pb-10 lg:pb-0",
        className,
      )}
    >
      {children}
    </div>
  );
}
