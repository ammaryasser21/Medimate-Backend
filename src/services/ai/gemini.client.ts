import { GoogleGenAI } from "@google/genai";
import { env } from "../../config/env";

export interface GeminiGenerateOptions {
  prompt: string;
  systemInstruction?: string;
  jsonMode?: boolean;
  file?: {
    buffer: Buffer;
    mimeType: string;
  };
  temperature?: number;
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY || env.GEMINI_API_KEY);
}

export async function callGemini(
  options: GeminiGenerateOptions
): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY || env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured");
  }

  const model = process.env.GEMINI_MODEL || env.GEMINI_MODEL;
  const ai = new GoogleGenAI({ apiKey });

  const parts: Array<
    { text: string } | { inlineData: { data: string; mimeType: string } }
  > = [];

  if (options.file) {
    parts.push({
      inlineData: {
        data: options.file.buffer.toString("base64"),
        mimeType: options.file.mimeType,
      },
    });
  }
  parts.push({ text: options.prompt });

  const response = await ai.models.generateContent({
    model,
    contents: [{ role: "user", parts }],
    config: {
      systemInstruction: options.systemInstruction,
      temperature: options.temperature ?? 0.2,
      ...(options.jsonMode ? { responseMimeType: "application/json" } : {}),
    },
  });

  const text = response.text?.trim();
  if (!text) {
    throw new Error("Gemini returned an empty response");
  }

  return text;
}
