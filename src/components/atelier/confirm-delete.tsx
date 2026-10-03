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

/**
 * Asks before anything is deleted. `children` renders the existing trigger and
 * gets `ask` to open the dialog - a render prop, so any button works without
 * needing to forward refs.
 */
export function ConfirmDelete({
  title,
  description = "This can't be undone.",
  onConfirm,
  children,
}: {
  title: string;
  description?: string;
  onConfirm: () => void;
  children: (ask: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {children(() => setOpen(true))}
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent className="w-[calc(100vw-1.5rem)] rounded-none sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="display text-display-xs">{title}</AlertDialogTitle>
            <AlertDialogDescription>{description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="micro rounded-none">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={onConfirm}
              className="micro rounded-none bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
