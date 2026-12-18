import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5001),
  CORS_ORIGINS: z
    .string()
    .default("https://medimate-v2.vercel.app,http://localhost:3000"),
  MONGO_URL: z.string().optional(),
  JWT_SECRET: z.string().min(16).optional(),
  JWT_EXPIRES_IN: z.string().default("1d"),

  // Primary AI: Google AI Studio (Gemini)
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default("gemini-2.5-flash"),

  // Fallback AI: Groq
  GROQ_API_KEY: z.string().optional(),
  GROQ_CHAT_MODEL: z.string().default("llama-3.3-70b-versatile"),
  GROQ_VISION_MODEL: z
    .string()
    .default("meta-llama/llama-4-scout-17b-16e-instruct"),

  // Optional Free OpenFDA key (upgrades free limit from 1k/day to 120k/day)
  OPENFDA_API_KEY: z.string().optional(),

  // Vercel Blob token for persistent avatar storage
  BLOB_READ_WRITE_TOKEN: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error(
    "Invalid environment variables:",
    parsed.error.flatten().fieldErrors
  );
  throw new Error("Environment validation failed");
}

export const env = {
  ...parsed.data,
  corsOriginList: parsed.data.CORS_ORIGINS.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
};

export function requireJwtSecret(): string {
  const secret = process.env.JWT_SECRET || env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error(
      "JWT_SECRET environment variable must be set and at least 16 characters long"
    );
  }
  return secret;
}

export function requireMongoUrl(): string {
  const url = process.env.MONGO_URL || env.MONGO_URL;
  if (!url) {
    throw new Error("MONGO_URL environment variable is required");
  }
  return url;
}
