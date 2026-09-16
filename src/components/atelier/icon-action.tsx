import type { ComponentProps, ReactNode } from "react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

type Props = ComponentProps<"button"> & {
  /** Tooltip copy - also used as the accessible label. */
  tip: string;
  children: ReactNode;
};

/** Square icon-only button with a hover tooltip and a consistent disabled style. */
export function IconAction({ tip, children, className = "", ...props }: Props) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={tip}
          className={`inline-flex items-center justify-center border border-border p-1.5 transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:border-dashed disabled:opacity-40 disabled:hover:bg-transparent ${className}`}
          {...props}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="micro rounded-none border border-border bg-foreground text-background">
        {tip}
      </TooltipContent>
    </Tooltip>
  );
}
