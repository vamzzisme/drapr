import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const dataUrl = z
  .string()
  .max(9_000_000)
  .refine((value) => value.startsWith("data:image/"), "Upload an image");

export const guestTryOn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        personDataUrl: dataUrl,
        garmentDataUrl: dataUrl,
        garmentDescription: z.string().max(200).default(""),
        clientId: z.string().min(6).max(64),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { runGuestTryOn } = await import("./guest-tryon.server");
    return runGuestTryOn(data);
  });
