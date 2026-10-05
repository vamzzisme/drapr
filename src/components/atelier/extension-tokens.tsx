import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDelete } from "@/components/atelier/confirm-delete";
import { Skeleton } from "@/components/ui/skeleton";
import {
  createExtensionTokenFn,
  listExtensionTokensFn,
  revokeExtensionTokenFn,
} from "@/lib/extension.functions";

/**
 * Pairing tokens for the Drapr browser extension. The raw token is shown once,
 * immediately after it is minted - only its hash is kept server-side.
 */
export function ExtensionTokens() {
  const client = useQueryClient();
  const list = useServerFn(listExtensionTokensFn);
  const create = useServerFn(createExtensionTokenFn);
  const revoke = useServerFn(revokeExtensionTokenFn);
  const [fresh, setFresh] = useState<string | null>(null);

  const tokens = useQuery({ queryKey: ["extension-tokens"], queryFn: () => list({}) });

  const mint = useMutation({
    mutationFn: () => create({ data: { label: "Browser extension" } }),
    onSuccess: (result) => {
      setFresh(result.token);
      void client.invalidateQueries({ queryKey: ["extension-tokens"] });
      toast.success("Token created. Copy it now: it is shown only once.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const drop = useMutation({
    mutationFn: (id: string) => revoke({ data: { id } }),
    onSuccess: () => {
      setFresh(null);
      void client.invalidateQueries({ queryKey: ["extension-tokens"] });
      toast.success("Token revoked");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div className="mt-8 border-t border-border pt-6">
      <h3 className="micro">Browser extension</h3>
      <p className="copy-sm mt-3 max-w-2xl text-muted-foreground">
        Connect the Drapr extension so you can drape any product you find while shopping. Create a
        token, paste it into the extension once, and revoke it any time.
      </p>

      {fresh ? (
        <div className="mt-4 max-w-2xl border border-foreground p-4">
          <p className="micro">Copy this token now</p>
          <code className="mt-2 block break-all font-mono text-sm">{fresh}</code>
          <button
            onClick={() => {
              void navigator.clipboard.writeText(fresh);
              toast.success("Copied");
            }}
            className="micro mt-3 border border-border px-4 py-2 hover:border-foreground"
          >
            Copy
          </button>
        </div>
      ) : null}

      <div className="mt-4 max-w-2xl space-y-2">
        {tokens.isLoading ? <Skeleton className="h-10 w-full" /> : null}
        {(tokens.data ?? []).map((token) => (
          <div
            key={token.id}
            className="flex items-center justify-between gap-4 border border-border px-4 py-3"
          >
            <div className="min-w-0">
              <p className="copy-sm truncate">{token.label ?? "Browser extension"}</p>
              <p className="micro text-muted-foreground">
                {token.lastUsedAt
                  ? `Last used ${new Date(token.lastUsedAt).toLocaleDateString()}`
                  : "Never used"}
              </p>
            </div>
            <ConfirmDelete
              title="Revoke this token?"
              description="The extension using it stops working until you paste in a new token."
              actionLabel="Revoke"
              onConfirm={() => drop.mutate(token.id)}
            >
              {(ask) => (
                <button
                  type="button"
                  onClick={ask}
                  className="micro shrink-0 border border-border px-4 py-2 hover:border-destructive hover:text-destructive"
                >
                  Revoke
                </button>
              )}
            </ConfirmDelete>
          </div>
        ))}
        {!tokens.isLoading && (tokens.data ?? []).length === 0 ? (
          <p className="copy-sm text-muted-foreground">No tokens yet.</p>
        ) : null}
      </div>

      <button
        onClick={() => mint.mutate()}
        disabled={mint.isPending}
        className="micro mt-4 bg-foreground px-6 py-3 text-background ink-fill ink-fill-invert disabled:opacity-40"
      >
        {mint.isPending ? "Creating…" : "Create token"}
      </button>
    </div>
  );
}
