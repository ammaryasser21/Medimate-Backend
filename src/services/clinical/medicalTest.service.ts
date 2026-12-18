import { AiProviderName, generateJsonWithFallback } from "../ai/ai.provider";
import { History, ITestEntry } from "../../models/history.model";
import { isDbConnected } from "../../config/db";

interface RawMedicalTestsResponse {
  medical_tests?: Array<{
    name?: string;
    value?: number | string;
    unit?: string;
    normalRange?: { min?: number | null; max?: number | null };
    category?: string;
    interpretation?: string;
  }>;
}

function inferCategory(testName: string): string {
  const lower = testName.toLowerCase();
  if (
    /(wbc differential|neutrophil|lymphocyte|monocyte|eosinophil|basophil|band)/.test(
      lower
    )
  ) {
    return "WBC Differential";
  }
  if (
    /(hemoglobin|hgb|rbc|erythrocyte|hct|hematocrit|mcv|mch|mchc|rdw)/.test(
      lower
    )
  ) {
    return "Hematology";
  }
  if (/(plt|platelet)/.test(lower)) return "Platelets";
  if (/(leukocyte|wbc)/.test(lower)) return "WBC";
  if (/(glucose|hba1c|sugar|insulin)/.test(lower)) return "Diabetes";
  if (/(cholesterol|ldl|hdl|triglyceride|lipid)/.test(lower)) {
    return "Lipid Profile";
  }
  if (/(creatinine|bun|urea|egfr|uric acid)/.test(lower)) {
    return "Renal Function";
  }
  if (/(liver|alt|ast|bilirubin|alp|albumin|ggt)/.test(lower)) {
    return "Liver Function";
  }
  if (/(tsh|t3|t4|thyroid)/.test(lower)) return "Thyroid Panel";
  if (/(vitamin|iron|ferritin|b12|calcium|potassium|sodium)/.test(lower)) {
    return "Vitamins & Electrolytes";
  }
  return "General Test";
}

function parseNumericValue(value: number | string | undefined): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const cleaned = value.replace(/%/g, "").trim();
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

function computePercentile(
  numericVal: number | null,
  min: number | null,
  max: number | null
): number | null {
  if (numericVal === null || min === null || max === null || max <= min) {
    return null;
  }
  const raw = Math.round(((numericVal - min) / (max - min)) * 100);
  return Math.max(0, Math.min(100, raw));
}

async function getPreviousTestValuesMap(
  userId?: string
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (!userId || !isDbConnected()) return map;

  try {
    const previousDocs = await History.find({
      userId,
      type: "medical-test",
    })
      .sort({ uploadedAt: -1 })
      .limit(5)
      .lean();

    for (const doc of previousDocs) {
      for (const test of doc.results?.tests ?? []) {
        const key = test.name.trim().toLowerCase();
        if (!map.has(key)) {
          const num = parseNumericValue(test.value);
          if (num !== null) {
            map.set(key, num);
          }
        }
      }
    }
  } catch {
    // Non-fatal: proceed without historical trend comparison
  }

  return map;
}

/**
 * Extracts ALL lab biomarkers AND patient-friendly interpretations in ONE batched Multimodal AI call
 * (replacing the old 1 + N Gemini call loop in Flask), and computes real historical trends
 * when an authenticated user has previous lab reports saved in MongoDB.
 */
export async function extractMedicalTestsFromDocument(
  fileBuffer: Buffer,
  mimeType: string,
  userId?: string
): Promise<{ medical_tests: ITestEntry[]; provider: AiProviderName }> {
  const systemInstruction = `You are a clinical laboratory report OCR and interpretation assistant.
Read the attached medical lab report image or PDF carefully and extract EVERY biomarker/test result AND a concise 2-sentence plain-English patient-friendly interpretation for each test in ONE single JSON response.

Return ONLY valid JSON matching:
{
  "medical_tests": [
    {
      "name": "Hemoglobin",
      "value": 14.2,
      "unit": "g/dL",
      "normalRange": { "min": 12.0, "max": 15.5 },
      "category": "Hematology",
      "interpretation": "Your hemoglobin is within the normal range, showing healthy oxygen-carrying capacity. Continue routine checkups as advised by your doctor."
    }
  ]
}

Rules:
- Use numeric values whenever possible (e.g., 14.2 instead of "14.2").
- If a reference range is a single comparator like "<200", set min: null and max: 200. If ">40", set min: 40 and max: null.
- For percentage tests (like Lymphocyte %, Basophil %), use the report's reference range (or 0-100 if omitted) and unit "%".
- Keep each interpretation empathetic, easy to understand, max 2 sentences.
- If no medical lab tests are present or the file is illegible, return {"medical_tests": []}.`;

  const prompt =
    "Extract all laboratory test results, reference ranges, categories, and brief patient-friendly interpretations from this document into the required JSON schema.";

  const [aiResult, previousValues] = await Promise.all([
    generateJsonWithFallback<
      RawMedicalTestsResponse | Array<Record<string, unknown>>
    >({
      systemInstruction,
      prompt,
      file: { buffer: fileBuffer, mimeType },
      temperature: 0.1,
    }),
    getPreviousTestValuesMap(userId),
  ]);

  const rawList = Array.isArray(aiResult.data)
    ? aiResult.data
    : Array.isArray(aiResult.data?.medical_tests)
      ? aiResult.data.medical_tests
      : [];

  const nowIso = new Date().toISOString();

  const medicalTests: ITestEntry[] = rawList
    .filter(
      (item) =>
        item &&
        typeof item.name === "string" &&
        item.name.trim() &&
        item.value !== undefined &&
        item.value !== null
    )
    .map((raw) => {
      const item = raw as {
        name: string;
        value: number | string;
        unit?: string;
        normalRange?: { min?: number | null; max?: number | null };
        category?: string;
        interpretation?: string;
      };

      const cleanName = item.name.trim();
      const numericVal = parseNumericValue(item.value);
      const min =
        typeof item.normalRange?.min === "number" &&
        Number.isFinite(item.normalRange.min)
          ? item.normalRange.min
          : null;
      const max =
        typeof item.normalRange?.max === "number" &&
        Number.isFinite(item.normalRange.max)
          ? item.normalRange.max
          : null;

      let critical = false;
      if (numericVal !== null) {
        if (min !== null && numericVal < min) critical = true;
        if (max !== null && numericVal > max) critical = true;
      }

      let trend = "No trend data";
      const prevVal = previousValues.get(cleanName.toLowerCase());
      if (numericVal !== null && prevVal !== undefined) {
        const diff = numericVal - prevVal;
        if (Math.abs(diff) < 0.001) {
          trend = "Stable";
        } else if (diff > 0) {
          trend = "Increasing";
        } else {
          trend = "Decreasing";
        }
      }

      return {
        name: cleanName,
        value: numericVal !== null ? numericVal : String(item.value).trim(),
        unit: item.unit ? String(item.unit).trim() : "",
        normalRange: { min, max },
        critical,
        trend,
        percentile: computePercentile(numericVal, min, max),
        lastUpdated: nowIso,
        category: item.category?.trim() || inferCategory(cleanName),
        interpretation:
          item.interpretation?.trim() ||
          "Please review this result with your healthcare provider.",
      };
    });

  return { medical_tests: medicalTests, provider: aiResult.provider };
}
