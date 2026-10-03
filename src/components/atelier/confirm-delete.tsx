import { useState, type ReactNode } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { haptic } from "@/lib/haptics";

/**
 * Asks before anything is deleted. `children` renders the existing trigger and
 * gets `ask` to open the dialog - a render prop, so any button works without
 * needing to forward refs.
 */
export function ConfirmDelete({
  title,
  description = "This can't be undone.",
  confirmText,
  actionLabel = "Delete",
  open: controlledOpen,
  onOpenChange,
  onConfirm,
  children,
}: {
  title: string;
  description?: string;
  /** For irreversible actions: the word the user must type before Delete unlocks. */
  confirmText?: string;
  /** Text on the confirm button; defaults to "Delete". */
  actionLabel?: string;
  /** Controlled mode, for triggers that unmount (menu items). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onConfirm: () => void;
  children?: (ask: () => void) => ReactNode;
}) {
  const [ownOpen, setOwnOpen] = useState(false);
  const open = controlledOpen ?? ownOpen;
  const setOpen = onOpenChange ?? setOwnOpen;
  const [typed, setTyped] = useState("");
  const locked = Boolean(confirmText) && typed.trim() !== confirmText;
  return (
    <>
      {children?.(() => {
        setTyped("");
        setOpen(true);
      })}
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent className="w-[calc(100vw-1.5rem)] rounded-none sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="display text-display-xs">{title}</AlertDialogTitle>
            <AlertDialogDescription>{description}</AlertDialogDescription>
          </AlertDialogHeader>
          {confirmText ? (
            <Input
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              placeholder={`Type ${confirmText} to confirm`}
              aria-label={`Type ${confirmText} to confirm`}
              autoComplete="off"
            />
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel className="micro rounded-none">Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={locked}
              onClick={() => {
                haptic(20);
                onConfirm();
              }}
              className="micro rounded-none bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {actionLabel}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
