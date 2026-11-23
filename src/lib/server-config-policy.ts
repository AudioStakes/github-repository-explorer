import "server-only";
import { z } from "zod";

const environmentSchema = z
  .object({
    deployment: z.enum(["local", "public"]).default("local"),
    token: z
      .string()
      .min(1)
      .refine((value) => !/\s/u.test(value))
      .optional(),
  })
  .refine((value) => value.deployment !== "public" || value.token !== undefined);

export function parseServerConfig(values: { deployment: unknown; token: unknown }) {
  return environmentSchema.safeParse({
    deployment: values.deployment,
    token: values.token === "" ? undefined : values.token,
  });
}
