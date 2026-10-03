import { toast } from "sonner";

/**
 * Hands a public look link to the user: the native share sheet on phones
 * (WhatsApp, Messages...), the clipboard everywhere else.
 */
export async function shareLink(slug: string, title: string) {
  const url = `${window.location.origin}/look/${slug}`;
  if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share({ title, text: "A look I put together in Drapr", url });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast.success("Link copied - paste it anywhere for a preview card");
  } catch {
    toast.success(`Public link: ${url}`);
  }
}
