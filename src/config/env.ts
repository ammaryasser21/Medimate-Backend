import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const emptyToUndefined = (val: unknown) =>
  typeof val === "string" && val.trim() === "" ? undefined : val;

const optionalString = () =>
  z.preprocess(emptyToUndefined, z.string().optional());

const envSchema = z.object({
  NODE_ENV: z.preprocess(
    emptyToUndefined,
    z.enum(["development", "test", "production"]).default("development")
  ),
  PORT: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().positive().default(5001)
  ),
  CORS_ORIGINS: z.preprocess(
    emptyToUndefined,
    z.string().default("https://medimate-v2.vercel.app,http://localhost:3000")
  ),
  MONGO_URL: optionalString(),
  JWT_SECRET: optionalString(),
  JWT_EXPIRES_IN: z.preprocess(emptyToUndefined, z.string().default("1d")),

  // Primary Free AI: Groq (Fast chat + Vision OCR, no credit card)
  GROQ_API_KEY: optionalString(),
  GROQ_CHAT_MODEL: z.preprocess(
    emptyToUndefined,
    z.string().default("llama-3.3-70b-versatile")
  ),
  GROQ_VISION_MODEL: z.preprocess(
    emptyToUndefined,
    z.string().default("qwen/qwen3.8-27b")
  ),

  // Secondary Free AI: OpenRouter (`openrouter/free` auto-routes free chat & vision models)
  OPENROUTER_API_KEY: optionalString(),
  OPENROUTER_MODEL: z.preprocess(
    emptyToUndefined,
    z.string().default("openrouter/free")
  ),

  // Optional Third Fallback: Google AI Studio (Gemini)
  GEMINI_API_KEY: optionalString(),
  GEMINI_MODEL: z.preprocess(
    emptyToUndefined,
    z.string().default("gemini-3.8-flash")
  ),

  // Optional Free OpenFDA key (upgrades free limit from 1k/day to 120k/day)
  OPENFDA_API_KEY: optionalString(),

  // Vercel Blob token for persistent avatar storage
  BLOB_READ_WRITE_TOKEN: optionalString(),
});

const parsed = envSchema.safeParse(process.env);

const data = parsed.success
  ? parsed.data
  : {
      NODE_ENV: "production" as const,
      PORT: 5001,
      CORS_ORIGINS: "https://medimate-v2.vercel.app,http://localhost:3000",
      MONGO_URL: process.env.MONGO_URL,
      JWT_SECRET: process.env.JWT_SECRET,
      JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || "1d",
      GROQ_API_KEY: process.env.GROQ_API_KEY,
      GROQ_CHAT_MODEL: process.env.GROQ_CHAT_MODEL || "llama-3.3-70b-versatile",
      GROQ_VISION_MODEL: process.env.GROQ_VISION_MODEL || "qwen/qwen3.8-27b",
      OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
      OPENROUTER_MODEL: process.env.OPENROUTER_MODEL || "openrouter/free",
      GEMINI_API_KEY: process.env.GEMINI_API_KEY,
      GEMINI_MODEL: process.env.GEMINI_MODEL || "gemini-3.8-flash",
      OPENFDA_API_KEY: process.env.OPENFDA_API_KEY,
      BLOB_READ_WRITE_TOKEN: process.env.BLOB_READ_WRITE_TOKEN,
    };

if (!parsed.success) {
  console.warn(
    "Environment validation warnings (using safe defaults):",
    parsed.error.flatten().fieldErrors
  );
}

export const env = {
  ...data,
  corsOriginList: data.CORS_ORIGINS.split(",")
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
