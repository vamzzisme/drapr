import { useMutation } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { MessageSquarePlus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { sendFeedback } from "@/lib/wardrobe.functions";

const KINDS = [
  { value: "bug", label: "Bug" },
  { value: "feature", label: "Feature" },
  { value: "design", label: "Design" },
  { value: "other", label: "Other" },
] as const;

type Kind = (typeof KINDS)[number]["value"];

/**
 * Feedback form. Uncontrolled with a `trigger`, or controlled with `open` +
 * `onOpenChange` (and `trigger={null}`) when opened from elsewhere.
 */
export function FeedbackDialog({
  trigger,
  open: controlledOpen,
  onOpenChange,
}: {
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [ownOpen, setOwnOpen] = useState(false);
  const open = controlledOpen ?? ownOpen;
  const setOpen = onOpenChange ?? setOwnOpen;
  const [kind, setKind] = useState<Kind>("bug");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");

  const submit = useMutation({
    mutationFn: () =>
      sendFeedback({
        data: {
          kind,
          message,
          email: email || null,
          pagePath: pathname,
          userAgent: typeof navigator === "undefined" ? null : navigator.userAgent,
        },
      }),
    onSuccess: () => {
      toast.success("Thank you, feedback received");
      setMessage("");
      setEmail("");
      setKind("bug");
      setOpen(false);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger === null ? null : (
        <DialogTrigger asChild>
          {trigger ?? (
            <button className="micro inline-flex items-center gap-2 border border-border px-3 py-1.5 transition-colors hover:border-foreground">
              <MessageSquarePlus className="h-3.5 w-3.5" />
              Feedback
            </button>
          )}
        </DialogTrigger>
      )}
      <DialogContent className="w-[calc(100vw-1.5rem)] p-5 sm:w-full sm:max-w-md sm:p-6">
        <DialogHeader>
          <DialogTitle className="display text-display-sm">Tell us what broke</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-0 sm:grid-cols-4">
            {KINDS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setKind(option.value)}
                className={`micro -ml-px border border-border py-2 transition-colors ${
                  kind === option.value
                    ? "bg-foreground text-background"
                    : "hover:border-foreground"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="feedback-message" className="micro">
              What happened / what would you like?
            </Label>
            <Textarea
              id="feedback-message"
              rows={5}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Steps you took, what you expected, what you saw…"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="feedback-email" className="micro">
              Email (optional, if you want a reply)
            </Label>
            <Input
              id="feedback-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
            />
          </div>

          <p className="micro text-muted-foreground">
            Sent from {pathname}. We attach your page and browser so bugs are reproducible.
          </p>
        </div>

        <DialogFooter>
          <button
            disabled={message.trim().length < 5 || submit.isPending}
            onClick={() => submit.mutate()}
            className="micro w-full border border-foreground bg-foreground px-4 py-2.5 text-background ink-fill ink-fill-invert disabled:opacity-40"
          >
            {submit.isPending ? "Sending…" : "Send feedback"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}