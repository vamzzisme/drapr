import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const listExtensionTokensFn = createServerFn({ method: "GET" }).handler(async () => {
  const { listExtensionTokens } = await import("./extension.server");
  return listExtensionTokens();
});

export const createExtensionTokenFn = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ label: z.string().max(60).optional() }).parse(input))
  .handler(async ({ data }) => {
    const { createExtensionToken } = await import("./extension.server");
    return createExtensionToken(data.label ?? null);
  });

export const revokeExtensionTokenFn = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { revokeExtensionToken } = await import("./extension.server");
    return revokeExtensionToken(data.id);
  });
