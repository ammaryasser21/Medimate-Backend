import { z } from "zod";

const medicineEntrySchema = z.object({
  id: z.coerce.number(),
  name: z.string().min(1),
  confidence: z.coerce.number().min(0).max(1).default(0.8),
  possibleMatches: z.array(z.string()).optional().default([]),
  dosage: z.string().nullable().optional(),
  frequency: z.string().nullable().optional(),
  duration: z.string().nullable().optional(),
  instructions: z.union([z.array(z.string()), z.string()]).optional().transform((v) => {
    if (typeof v === "string") return v ? [v] : [];
    return v ?? [];
  }),
  warnings: z.union([z.array(z.string()), z.string()]).optional().transform((v) => {
    if (typeof v === "string") return v ? [v] : [];
    return v ?? [];
  }),
  category: z.string().nullable().optional(),
  timeOfDay: z
    .enum(["morning", "afternoon", "evening", "night", "multiple"])
    .nullable()
    .optional(),
  withFood: z.boolean().nullable().optional(),
  withWater: z.boolean().nullable().optional(),
});

const testEntrySchema = z.object({
  name: z.string().min(1),
  value: z.union([z.number(), z.string()]),
  unit: z.string().default(""),
  normalRange: z
    .object({
      min: z.number().nullable().optional(),
      max: z.number().nullable().optional(),
    })
    .optional(),
  critical: z.boolean().optional().default(false),
  trend: z.string().optional(),
  percentile: z.number().nullable().optional(),
  lastUpdated: z.union([z.string(), z.date()]).optional(),
  category: z.string().optional(),
  interpretation: z.string().optional(),
});

export const savePrescriptionHistorySchema = z.object({
  fileName: z.string().trim().min(1, "fileName is required"),
  results: z.object({
    medicines: z.array(medicineEntrySchema).default([]),
  }),
});

export const saveMedicalTestHistorySchema = z.object({
  fileName: z.string().trim().min(1, "fileName is required"),
  results: z.object({
    tests: z.array(testEntrySchema).default([]),
  }),
});

export const historyQuerySchema = z.object({
  type: z.enum(["prescription", "medical-test"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});
