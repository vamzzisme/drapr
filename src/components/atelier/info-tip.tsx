import { Info } from "lucide-react";
import type { ReactNode } from "react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/**
 * A small "i" that opens a short explanation. A popover, not a hover tooltip,
 * so it works with a tap on phones as well as a click or keyboard.
 */
export function InfoTip({ children, label = "More info" }: { children: ReactNode; label?: string }) {
  return (
    <Popover>
      <PopoverTrigger
        type="button"
        aria-label={label}
        className="inline-flex size-5 shrink-0 items-center justify-center rounded-full align-middle text-muted-foreground transition-colors hover:text-foreground focus-visible:text-foreground"
      >
        <Info className="size-3.5" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent side="top" align="start" className="copy-sm w-64 rounded-none p-3 normal-case tracking-normal">
        {children}
      </PopoverContent>
    </Popover>
  );
}
