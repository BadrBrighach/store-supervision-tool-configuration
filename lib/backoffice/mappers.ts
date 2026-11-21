import { z } from "zod"

export function validateBackofficePayload<T>(payload: unknown, schema: z.ZodType<T>): T {
  return schema.parse(payload)
}
