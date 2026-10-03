import { useState, type ReactNode } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

export type ShareChoice = { includeRender: boolean; showOwner: boolean };

/**
 * Asks what goes on the public page before a link is made. Nothing personal
 * is shared by default: the render and the owner's name are both opt-in.
 * `children` renders the trigger and gets `ask` to open the dialog.
 */
export function ShareDialog({
  title = "Share this look",
  renderAvailable,
  initial,
  onShare,
  children,
}: {
  title?: string;
  /** Whether there is a try-on render that could go on the page. */
  renderAvailable: boolean;
  initial?: Partial<ShareChoice>;
  onShare: (choice: ShareChoice) => void;
  children: (ask: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [includeRender, setIncludeRender] = useState(false);
  const [showOwner, setShowOwner] = useState(false);

  function ask() {
    setIncludeRender(Boolean(initial?.includeRender) && renderAvailable);
    setShowOwner(Boolean(initial?.showOwner));
    setOpen(true);
  }

  return (
    <>
      {children(ask)}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-[calc(100vw-1.5rem)] rounded-none sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="display text-display-xs">{title}</DialogTitle>
            <DialogDescription>
              Anyone with the link can see the pieces. Choose what else is on the page.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {renderAvailable ? (
              <div className="flex items-start justify-between gap-6">
                <Label htmlFor="share-render" className="copy-sm leading-snug">
                  Include my try-on photo
                  <span className="mt-1 block text-muted-foreground">
                    Shows you wearing the look.
                  </span>
                </Label>
                <Switch
                  id="share-render"
                  checked={includeRender}
                  onCheckedChange={setIncludeRender}
                />
              </div>
            ) : null}
            <div className="flex items-start justify-between gap-6">
              <Label htmlFor="share-owner" className="copy-sm leading-snug">
                Show my name
                <span className="mt-1 block text-muted-foreground">
                  Adds "Styled by" with your profile name.
                </span>
              </Label>
              <Switch id="share-owner" checked={showOwner} onCheckedChange={setShowOwner} />
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onShare({ includeRender: includeRender && renderAvailable, showOwner });
            }}
            className="micro w-full bg-foreground py-3 text-background ink-fill ink-fill-invert"
          >
            Create link
          </button>
        </DialogContent>
      </Dialog>
    </>
  );
}
