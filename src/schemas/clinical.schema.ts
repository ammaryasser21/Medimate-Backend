import { z } from "zod";

export const chatRequestSchema = z.object({
  message: z.string().trim().min(1, "Message is required").max(4000),
  chat_history: z
    .array(
      z.object({
        type: z.enum(["user", "bot", "assistant"]).default("user"),
        content: z.string().max(4000),
      })
    )
    .max(30)
    .optional()
    .default([]),
});

export const drugInteractionsRequestSchema = z.object({
  primary_drug: z.string().trim().min(1, "primary_drug is required").max(200),
  related_drugs: z
    .array(z.string().trim().min(1).max(200))
    .min(1, "At least one valid related_drug is required")
    .max(20),
});

export const medicinesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(6),
  search: z.string().trim().max(200).optional().default(""),
  classes: z.string().optional().default(""),
  uses: z.string().optional().default(""),
});

export const autocompleteQuerySchema = z.object({
  q: z.string().trim().min(1, "Query parameter q is required").max(120),
  limit: z.coerce.number().int().min(1).max(30).default(10),
});

export const recommendationsRequestSchema = z.object({
  age: z.coerce.number().int().min(1).max(120).optional(),
  goals: z.array(z.string().trim().max(200)).max(10).optional().default([]),
  conditions: z.array(z.string().trim().max(200)).max(15).optional().default([]),
  medications: z.array(z.string().trim().max(200)).max(20).optional().default([]),
  includeHistory: z.boolean().optional().default(true),
});
