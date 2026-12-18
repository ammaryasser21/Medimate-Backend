import { callGemini, isGeminiConfigured } from "./gemini.client";
import { callGroq, isGroqConfigured } from "./groq.client";
import { AppError } from "../../utils/AppError";
import { logger } from "../../utils/logger";

export interface AiRequestOptions {
  prompt: string;
  systemInstruction?: string;
  jsonMode?: boolean;
  file?: {
    buffer: Buffer;
    mimeType: string;
  };
  temperature?: number;
}

export interface AiResult<T = string> {
  data: T;
  provider: "gemini" | "groq";
}

export function getAiProvidersStatus() {
  return {
    gemini: isGeminiConfigured(),
    groq: isGroqConfigured(),
  };
}

/**
 * Extracts and parses JSON from an LLM response, gracefully stripping code fences or surrounding prose.
 */
export function parseAiJson<T>(rawText: string): T {
  const stripped = rawText
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(stripped) as T;
  } catch {
    const match = stripped.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
    if (!match) {
      throw new Error("No valid JSON payload found in AI response");
    }
    return JSON.parse(match[1]) as T;
  }
}

/**
 * Generates text/JSON using Gemini as primary and automatically falls back to Groq
 * if Gemini fails (e.g., 429 rate limit, 503 overload, or missing API key).
 */
export async function generateWithFallback(
  options: AiRequestOptions
): Promise<AiResult<string>> {
  const errors: string[] = [];

  if (isGeminiConfigured()) {
    try {
      const text = await callGemini(options);
      return { data: text, provider: "gemini" };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`gemini: ${msg}`);
      logger.warn("Primary AI provider (Gemini) failed; attempting Groq fallback", {
        error: msg,
      });
    }
  }

  if (isGroqConfigured()) {
    try {
      const text = await callGroq(options);
      return { data: text, provider: "groq" };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`groq: ${msg}`);
      logger.error("Fallback AI provider (Groq) also failed", { error: msg });
    }
  }

  if (errors.length === 0) {
    throw AppError.create(
      503,
      "No AI provider configured. Set GEMINI_API_KEY and/or GROQ_API_KEY."
    );
  }

  throw AppError.create(
    503,
    "AI service is temporarily unavailable. Please try again shortly.",
    errors
  );
}

export async function generateJsonWithFallback<T>(
  options: AiRequestOptions
): Promise<AiResult<T>> {
  const result = await generateWithFallback({
    ...options,
    jsonMode: true,
  });

  try {
    const parsed = parseAiJson<T>(result.data);
    return { data: parsed, provider: result.provider };
  } catch (err) {
    logger.error("Failed to parse JSON from AI response", {
      provider: result.provider,
      error: err instanceof Error ? err.message : String(err),
    });
    throw AppError.create(
      502,
      "AI returned an unexpected response format. Please retry."
    );
  }
}
