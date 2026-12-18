import { env } from "../../config/env";

export interface OpenRouterGenerateOptions {
  prompt: string;
  systemInstruction?: string;
  jsonMode?: boolean;
  file?: {
    buffer: Buffer;
    mimeType: string;
  };
  temperature?: number;
}

const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";

export function isOpenRouterConfigured(): boolean {
  return Boolean(process.env.OPENROUTER_API_KEY || env.OPENROUTER_API_KEY);
}

/**
 * Calls OpenRouter using `openrouter/free` (automatically selects an available free model,
 * and automatically filters for vision-capable free models when an image is attached).
 */
export async function callOpenRouter(
  options: OpenRouterGenerateOptions
): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY || env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not configured");
  }

  const model = process.env.OPENROUTER_MODEL || env.OPENROUTER_MODEL;
  const messages: Array<{ role: string; content: unknown }> = [];

  if (options.systemInstruction) {
    messages.push({ role: "system", content: options.systemInstruction });
  }

  if (options.file && options.file.mimeType === "application/pdf") {
    const pdfParseModule = await import("pdf-parse");
    const pdfParse =
      (
        pdfParseModule as unknown as {
          default?: (buf: Buffer) => Promise<{ text?: string }>;
        }
      ).default ??
      (pdfParseModule as unknown as (
        buf: Buffer
      ) => Promise<{ text?: string }>);
    const parsedPdf = await pdfParse(options.file.buffer);
    const extractedText = parsedPdf.text?.trim();
    if (!extractedText) {
      throw new Error("PDF contains no selectable text for OpenRouter extraction");
    }
    messages.push({
      role: "user",
      content: `${options.prompt}\n\nDocument text:\n${extractedText}`,
    });
  } else if (options.file) {
    const dataUrl = `data:${options.file.mimeType};base64,${options.file.buffer.toString("base64")}`;
    messages.push({
      role: "user",
      content: [
        { type: "text", text: options.prompt },
        { type: "image_url", image_url: { url: dataUrl } },
      ],
    });
  } else {
    messages.push({ role: "user", content: options.prompt });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45_000);

  try {
    const res = await fetch(OPENROUTER_API_URL, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://medimate-v2.vercel.app",
        "X-Title": "Medimate Healthcare API",
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: options.temperature ?? 0.2,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`OpenRouter HTTP ${res.status}: ${errText.slice(0, 300)}`);
    }

    const payload = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };

    const content = payload.choices?.[0]?.message?.content?.trim();
    if (!content) {
      throw new Error("OpenRouter returned an empty response");
    }
    return content;
  } finally {
    clearTimeout(timer);
  }
}
