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

export async function callGroq(options: GroqGenerateOptions): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY || env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("GROQ_API_KEY is not configured");
  }

  const groq = new Groq({ apiKey });

  // Handle PDF fallback by extracting embedded text via lazy-loaded pdf-parse, then sending to chat model
  if (options.file && options.file.mimeType === "application/pdf") {
    const pdfParseModule = await import("pdf-parse");
    const pdfParse =
      (pdfParseModule as unknown as { default?: (buf: Buffer) => Promise<{ text?: string }> }).default ??
      (pdfParseModule as unknown as (buf: Buffer) => Promise<{ text?: string }>);
    const parsedPdf = await pdfParse(options.file.buffer);
    const extractedText = parsedPdf.text?.trim();
    if (!extractedText) {
      throw new Error(
        "PDF contains no selectable text for Groq fallback (scanned PDFs require Gemini multimodal)"
      );
    }

    const model = process.env.GROQ_CHAT_MODEL || env.GROQ_CHAT_MODEL;
    const completion = await groq.chat.completions.create({
      model,
      temperature: options.temperature ?? 0.1,
      ...(options.jsonMode ? { response_format: { type: "json_object" } } : {}),
      messages: [
        ...(options.systemInstruction
          ? [{ role: "system" as const, content: options.systemInstruction }]
          : []),
        {
          role: "user" as const,
          content: `${options.prompt}\n\nDocument text:\n${extractedText}`,
        },
      ],
    });

    const content = completion.choices[0]?.message?.content?.trim();
    if (!content) throw new Error("Groq returned an empty PDF response");
    return content;
  }

  // Image multimodal fallback via Groq Vision model
  if (options.file) {
    const visionModel = process.env.GROQ_VISION_MODEL || env.GROQ_VISION_MODEL;
    const dataUrl = `data:${options.file.mimeType};base64,${options.file.buffer.toString("base64")}`;

    const completion = await groq.chat.completions.create({
      model: visionModel,
      temperature: options.temperature ?? 0.1,
      ...(options.jsonMode ? { response_format: { type: "json_object" } } : {}),
      messages: [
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
      ],
    });

    const content = completion.choices[0]?.message?.content?.trim();
    if (!content) throw new Error("Groq Vision returned an empty response");
    return content;
  }

  // Standard text completion
  const chatModel = process.env.GROQ_CHAT_MODEL || env.GROQ_CHAT_MODEL;
  const completion = await groq.chat.completions.create({
    model: chatModel,
    temperature: options.temperature ?? 0.2,
    ...(options.jsonMode ? { response_format: { type: "json_object" } } : {}),
    messages: [
      ...(options.systemInstruction
        ? [{ role: "system" as const, content: options.systemInstruction }]
        : []),
      { role: "user", content: options.prompt },
    ],
  });

  const content = completion.choices[0]?.message?.content?.trim();
  if (!content) throw new Error("Groq returned an empty chat response");
  return content;
}
