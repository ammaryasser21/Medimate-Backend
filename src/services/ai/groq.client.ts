import Groq from "groq-sdk";
import { env } from "../../config/env";

export interface GroqGenerateOptions {
  prompt: string;
  systemInstruction?: string;
  jsonMode?: boolean;
  file?: {
    buffer: Buffer;
    mimeType: string;
  };
  temperature?: number;
}

export function isGroqConfigured(): boolean {
  return Boolean(process.env.GROQ_API_KEY || env.GROQ_API_KEY);
}

async function runGroqCompletion(
  groq: Groq,
  params: {
    model: string;
    messages: Array<{ role: "system" | "user"; content: unknown }>;
    temperature: number;
    jsonMode?: boolean;
  }
): Promise<string> {
  const createCall = async (useStrictJson: boolean) => {
    const completion = await groq.chat.completions.create({
      model: params.model,
      temperature: params.temperature,
      ...(useStrictJson ? { response_format: { type: "json_object" } } : {}),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      messages: params.messages as any,
    });
    const content = completion.choices[0]?.message?.content?.trim();
    if (!content) {
      throw new Error(`Groq model ${params.model} returned an empty response`);
    }
    return content;
  };

  try {
    return await createCall(Boolean(params.jsonMode));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // If Groq rejects strict json_object formatting (e.g., json_validate_failed), retry without strict mode
    if (params.jsonMode && /json_validate_failed|response_format/i.test(msg)) {
      return await createCall(false);
    }
    throw err;
  }
}

export async function callGroq(options: GroqGenerateOptions): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY || env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("GROQ_API_KEY is not configured");
  }

  const groq = new Groq({ apiKey });
  const chatModel = process.env.GROQ_CHAT_MODEL || env.GROQ_CHAT_MODEL;
  const fastFallbackModel = "llama-3.1-8b-instant";

  // 1. PDF handling: lazy-load pdf-parse to extract text, then analyze via fast chat model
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
      throw new Error(
        "PDF contains no selectable text (scanned PDFs require a vision model or image upload)"
      );
    }

    const messages: Array<{ role: "system" | "user"; content: unknown }> = [
      ...(options.systemInstruction
        ? [{ role: "system" as const, content: options.systemInstruction }]
        : []),
      {
        role: "user" as const,
        content: `${options.prompt}\n\nDocument text:\n${extractedText}`,
      },
    ];

    try {
      return await runGroqCompletion(groq, {
        model: chatModel,
        messages,
        temperature: options.temperature ?? 0.1,
        jsonMode: options.jsonMode,
      });
    } catch {
      return await runGroqCompletion(groq, {
        model: fastFallbackModel,
        messages,
        temperature: options.temperature ?? 0.1,
        jsonMode: options.jsonMode,
      });
    }
  }

  // 2. Image multimodal OCR via Groq's active vision model (qwen/qwen3.8-27b)
  if (options.file) {
    const visionModel = process.env.GROQ_VISION_MODEL || env.GROQ_VISION_MODEL;
    const dataUrl = `data:${options.file.mimeType};base64,${options.file.buffer.toString("base64")}`;

    const messages: Array<{ role: "system" | "user"; content: unknown }> = [
      ...(options.systemInstruction
        ? [{ role: "system" as const, content: options.systemInstruction }]
        : []),
      {
        role: "user",
        content: [
          { type: "text", text: options.prompt },
          { type: "image_url", image_url: { url: dataUrl } },
        ],
      },
    ];

    return await runGroqCompletion(groq, {
      model: visionModel,
      messages,
      temperature: options.temperature ?? 0.1,
      jsonMode: options.jsonMode,
    });
  }

  // 3. Standard text completion with automatic fallback from 70B -> 8B instant if rate-limited
  const messages: Array<{ role: "system" | "user"; content: unknown }> = [
    ...(options.systemInstruction
      ? [{ role: "system" as const, content: options.systemInstruction }]
      : []),
    { role: "user", content: options.prompt },
  ];

  try {
    return await runGroqCompletion(groq, {
      model: chatModel,
      messages,
      temperature: options.temperature ?? 0.2,
      jsonMode: options.jsonMode,
    });
  } catch (err) {
    if (chatModel === fastFallbackModel) throw err;
    return await runGroqCompletion(groq, {
      model: fastFallbackModel,
      messages,
      temperature: options.temperature ?? 0.2,
      jsonMode: options.jsonMode,
    });
  }
}
