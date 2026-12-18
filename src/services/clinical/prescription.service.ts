import { AiProviderName, generateJsonWithFallback } from "../ai/ai.provider";
import { IMedicineEntry } from "../../models/history.model";

interface RawPrescriptionResponse {
  prescriptions?: Array<Partial<IMedicineEntry>>;
}

const VALID_TIME_OF_DAY = new Set([
  "morning",
  "afternoon",
  "evening",
  "night",
  "multiple",
]);

function normalizeStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((v) => String(v).trim()).filter(Boolean);
  }
  if (typeof value === "string" && value.trim()) {
    return [value.trim()];
  }
  return [];
}

/**
 * Extracts structured prescription medications directly from an uploaded image or PDF
 * using Multimodal Gemini (with automatic Groq Vision / PDF-text fallback).
 */
export async function extractPrescriptionFromDocument(
  fileBuffer: Buffer,
  mimeType: string
): Promise<{ prescriptions: IMedicineEntry[]; provider: AiProviderName }> {
  const systemInstruction = `You are a clinical pharmacy OCR and prescription extraction specialist.
Carefully read the attached prescription image or PDF (including handwritten prescriptions).
Return ONLY valid JSON matching this exact object structure:
{
  "prescriptions": [
    {
      "id": 1,
      "name": "Amoxicillin",
      "confidence": 0.95,
      "possibleMatches": ["Amoxicillin 500mg", "Amoxil"],
      "dosage": "500mg",
      "frequency": "twice daily",
      "duration": "7 days",
      "instructions": ["Take with food", "Complete full course"],
      "warnings": ["May cause stomach upset"],
      "category": "Antibiotic",
      "timeOfDay": "multiple",
      "withFood": true,
      "withWater": true
    }
  ]
}

Rules:
- For missing metadata (category, timeOfDay, withFood, withWater, warnings, instructions), infer clinically accurate defaults based on the medication name when confident; otherwise set to null.
- "timeOfDay" must be one of "morning", "afternoon", "evening", "night", "multiple", or null.
- "confidence" must be a number between 0.0 and 1.0 reflecting legibility.
- If the image/PDF is illegible or contains no prescription medications, return {"prescriptions": []}.`;

  const prompt =
    "Extract every prescribed medication from this medical prescription document into the required JSON schema.";

  const result = await generateJsonWithFallback<
    RawPrescriptionResponse | Array<Partial<IMedicineEntry>>
  >({
    systemInstruction,
    prompt,
    file: { buffer: fileBuffer, mimeType },
    temperature: 0.1,
  });

  const rawList = Array.isArray(result.data)
    ? result.data
    : Array.isArray(result.data?.prescriptions)
      ? result.data.prescriptions
      : [];

  const prescriptions: IMedicineEntry[] = rawList
    .filter((item) => item && typeof item.name === "string" && item.name.trim())
    .map((item, idx) => {
      const confidence =
        typeof item.confidence === "number" &&
        item.confidence >= 0 &&
        item.confidence <= 1
          ? item.confidence
          : 0.85;

      const rawTime =
        typeof item.timeOfDay === "string"
          ? item.timeOfDay.toLowerCase().trim()
          : null;
      const timeOfDay =
        rawTime && VALID_TIME_OF_DAY.has(rawTime)
          ? (rawTime as IMedicineEntry["timeOfDay"])
          : null;

      return {
        id: typeof item.id === "number" ? item.id : idx + 1,
        name: String(item.name).trim(),
        confidence,
        possibleMatches: normalizeStringArray(item.possibleMatches),
        dosage: item.dosage ? String(item.dosage).trim() : null,
        frequency: item.frequency ? String(item.frequency).trim() : null,
        duration: item.duration ? String(item.duration).trim() : null,
        instructions: normalizeStringArray(item.instructions),
        warnings: normalizeStringArray(item.warnings),
        category: item.category ? String(item.category).trim() : null,
        timeOfDay,
        withFood: typeof item.withFood === "boolean" ? item.withFood : null,
        withWater: typeof item.withWater === "boolean" ? item.withWater : null,
      };
    });

  return { prescriptions, provider: result.provider };
}
