import type { ComponentProps, ReactNode } from "react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

type Props = ComponentProps<"button"> & {
  /** Tooltip copy - also used as the accessible label. */
  tip: string;
  children: ReactNode;
};

/** Round icon-only button with a hover tooltip and a consistent disabled style. */
export function IconAction({ tip, children, className = "", ...props }: Props) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={tip}
          className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary transition-colors hover:bg-sand disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
          {...props}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="micro bg-foreground text-background">
        {tip}
      </TooltipContent>
    </Tooltip>
  );
}
