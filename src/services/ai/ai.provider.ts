import { callGroq, isGroqConfigured } from "./groq.client";
import { callOpenRouter, isOpenRouterConfigured } from "./openrouter.client";
import { callGemini, isGeminiConfigured } from "./gemini.client";
import { AppError } from "../../utils/AppError";
import { logger } from "../../utils/logger";

export type AiProviderName = "groq" | "openrouter" | "gemini";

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
  provider: AiProviderName;
}

export function getAiProvidersStatus() {
  return {
    groq: isGroqConfigured(),
    openrouter: isOpenRouterConfigured(),
    gemini: isGeminiConfigured(),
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
 * Multi-provider free AI router:
 * 1. Groq (primary — fastest free tier for chat + Qwen Vision OCR)
 * 2. OpenRouter (`openrouter/free` — auto-routes across active free text & vision models)
 * 3. Gemini (optional third fallback if a valid Google AI Studio key is provided)
 */
export async function generateWithFallback(
  options: AiRequestOptions
): Promise<AiResult<string>> {
  const errors: string[] = [];

  const providers: Array<{
    name: AiProviderName;
    enabled: () => boolean;
    call: (opts: AiRequestOptions) => Promise<string>;
  }> = [
    { name: "groq", enabled: isGroqConfigured, call: callGroq },
    { name: "openrouter", enabled: isOpenRouterConfigured, call: callOpenRouter },
    { name: "gemini", enabled: isGeminiConfigured, call: callGemini },
  ];

  for (const provider of providers) {
    if (!provider.enabled()) continue;
    try {
      const text = await provider.call(options);
      return { data: text, provider: provider.name };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`${provider.name}: ${msg}`);
      logger.warn(`AI provider (${provider.name}) failed; trying next fallback`, {
        error: msg,
      });
    }
  }

  if (errors.length === 0) {
    throw AppError.create(
      503,
      "No AI provider configured. Set GROQ_API_KEY and/or OPENROUTER_API_KEY."
    );
  }

  logger.error("All configured AI providers failed", { errors });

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
