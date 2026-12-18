import { env } from "../../config/env";
import { normalizeDrugName, NormalizedDrug } from "./rxnav.service";
import {
  generateJsonWithFallback,
  getAiProvidersStatus,
} from "../ai/ai.provider";
import { logger } from "../../utils/logger";

const OPENFDA_LABEL_URL = "https://api.fda.gov/drug/label.json";

export type InteractionSeverity = "major" | "moderate" | "minor" | "none";

export interface DrugInteractionEntry {
  drug: string;
  normalized_drug?: string;
  interactions: string[];
  has_interactions: boolean;
  severity: InteractionSeverity;
  clinical_summary?: string;
  message?: string;
}

export interface DrugInteractionsResponse {
  primary_drug: string;
  normalized_primary_drug?: string;
  interactions: DrugInteractionEntry[];
  summary: {
    total_drugs_checked: number;
    drugs_with_interactions: number;
  };
  sources: string[];
}

interface OpenFdaLabelResult {
  drug_interactions?: string[];
  boxed_warning?: string[];
  contraindications?: string[];
  openfda?: {
    brand_name?: string[];
    generic_name?: string[];
    pharm_class_epc?: string[];
  };
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function fetchOpenFdaInteractionText(
  terms: string[]
): Promise<string> {
  const uniqueTerms = Array.from(
    new Set(terms.map((t) => t.trim()).filter(Boolean))
  );
  const apiKey = process.env.OPENFDA_API_KEY || env.OPENFDA_API_KEY;
  const keyParam = apiKey ? `&api_key=${encodeURIComponent(apiKey)}` : "";

  // Try structured openfda generic/brand lookup first, then fallback to drug_interactions text search
  const queries: string[] = [];
  for (const term of uniqueTerms) {
    const safe = term.replace(/"/g, "");
    queries.push(`openfda.generic_name:"${safe}"`);
    queries.push(`openfda.brand_name:"${safe}"`);
  }
  if (uniqueTerms[0]) {
    const safe = uniqueTerms[0].replace(/"/g, "");
    queries.push(`drug_interactions:"${safe}"`);
  }

  for (const searchExpr of queries) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const url = `${OPENFDA_LABEL_URL}?search=${encodeURIComponent(searchExpr)}&limit=3${keyParam}`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) continue;

      const data = (await res.json()) as { results?: OpenFdaLabelResult[] };
      const texts: string[] = [];
      for (const item of data.results ?? []) {
        if (item.drug_interactions?.length) {
          texts.push(...item.drug_interactions);
        }
        if (item.contraindications?.length) {
          texts.push(...item.contraindications);
        }
      }
      if (texts.length > 0) {
        return texts.join(" ");
      }
    } catch {
      // Try next query
    } finally {
      clearTimeout(timer);
    }
  }

  return "";
}

function extractMatchingSentences(
  labelText: string,
  searchTerms: string[]
): string[] {
  if (!labelText) return [];
  const sentences = labelText
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 15 && s.length < 700);

  const uniqueTerms = Array.from(
    new Set(searchTerms.map((t) => t.trim()).filter((t) => t.length >= 3))
  );

  const matched = new Set<string>();
  for (const term of uniqueTerms) {
    const regex = new RegExp(`\\b${escapeRegExp(term)}\\b`, "i");
    for (const sentence of sentences) {
      if (regex.test(sentence)) {
        matched.add(sentence);
        if (matched.size >= 5) break;
      }
    }
  }

  return Array.from(matched);
}

function heuristicSeverity(sentences: string[]): InteractionSeverity {
  if (sentences.length === 0) return "none";
  const combined = sentences.join(" ").toLowerCase();
  if (
    /(contraindicated|life-threatening|fatal|boxed warning|do not co-administer|avoid concomitant|severe|bleeding|rhabdomyolysis|serotonin syndrome|qt prolongation)/i.test(
      combined
    )
  ) {
    return "major";
  }
  if (
    /(monitor|caution|adjust dose|increase[sd]? (?:risk|plasma|exposure)|decrease[sd]? efficacy|interaction)/i.test(
      combined
    )
  ) {
    return "moderate";
  }
  return "minor";
}

interface AiSeverityAssessment {
  assessments: Array<{
    drug: string;
    severity: InteractionSeverity;
    clinical_summary: string;
  }>;
}

/**
 * Checks drug-drug interactions using:
 * 1. NIH RxNav/RxNorm brand->generic normalization
 * 2. Bi-directional OpenFDA Drug Label extraction
 * 3. Optional single-call AI severity classification grounded strictly in FDA text
 */
export async function checkDrugInteractions(
  primaryDrug: string,
  relatedDrugs: string[]
): Promise<DrugInteractionsResponse> {
  const [primaryNorm, ...relatedNorms]: NormalizedDrug[] = await Promise.all([
    normalizeDrugName(primaryDrug),
    ...relatedDrugs.map((d) => normalizeDrugName(d)),
  ]);

  const primaryTerms = [primaryNorm.original, ...primaryNorm.ingredients];
  const primaryLabelText = await fetchOpenFdaInteractionText(primaryTerms);

  const entries: DrugInteractionEntry[] = await Promise.all(
    relatedNorms.map(async (relNorm) => {
      const relatedTerms = [relNorm.original, ...relNorm.ingredients];
      const forwardMatches = extractMatchingSentences(
        primaryLabelText,
        relatedTerms
      );

      // Bi-directional check if primary label didn't mention related drug
      let reverseMatches: string[] = [];
      if (forwardMatches.length === 0) {
        const relatedLabelText = await fetchOpenFdaInteractionText(relatedTerms);
        reverseMatches = extractMatchingSentences(
          relatedLabelText,
          primaryTerms
        );
      }

      const combined = Array.from(
        new Set([...forwardMatches, ...reverseMatches])
      ).slice(0, 6);

      if (combined.length > 0) {
        return {
          drug: relNorm.original,
          normalized_drug: relNorm.normalizedName,
          interactions: combined,
          has_interactions: true,
          severity: heuristicSeverity(combined),
        };
      }

      return {
        drug: relNorm.original,
        normalized_drug: relNorm.normalizedName,
        interactions: [],
        has_interactions: false,
        severity: "none" as InteractionSeverity,
        message: `No interactions found in FDA labels between ${primaryNorm.original} and ${relNorm.original}`,
      };
    })
  );

  // Enrich detected FDA interactions with plain-English clinical summary & calibrated severity in 1 AI call
  const withInteractions = entries.filter((e) => e.has_interactions);
  const aiStatus = getAiProvidersStatus();

  if (
    withInteractions.length > 0 &&
    (aiStatus.groq || aiStatus.openrouter || aiStatus.gemini)
  ) {
    try {
      const prompt = `You are a clinical pharmacology assistant. Based strictly on the official FDA drug label excerpts below for primary drug "${primaryNorm.original}" (${primaryNorm.normalizedName}), classify the severity ("major", "moderate", or "minor") and write a concise 1-2 sentence patient-friendly clinical summary for each interacting drug.

Return valid JSON only matching:
{
  "assessments": [
    { "drug": "DrugName", "severity": "major|moderate|minor", "clinical_summary": "..." }
  ]
}

FDA Excerpts:
${JSON.stringify(
  withInteractions.map((e) => ({
    drug: e.drug,
    excerpts: e.interactions.slice(0, 3),
  }))
)}`;

      const aiRes = await generateJsonWithFallback<AiSeverityAssessment>({
        prompt,
        temperature: 0.1,
      });

      for (const assessment of aiRes.data.assessments ?? []) {
        const match = entries.find(
          (e) => e.drug.toLowerCase() === assessment.drug.toLowerCase()
        );
        if (match && match.has_interactions) {
          if (
            ["major", "moderate", "minor"].includes(assessment.severity)
          ) {
            match.severity = assessment.severity;
          }
          if (assessment.clinical_summary) {
            match.clinical_summary = assessment.clinical_summary;
          }
        }
      }
    } catch (error) {
      logger.warn("AI severity enrichment skipped; returning heuristic FDA results", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return {
    primary_drug: primaryNorm.original,
    normalized_primary_drug: primaryNorm.normalizedName,
    interactions: entries,
    summary: {
      total_drugs_checked: entries.length,
      drugs_with_interactions: entries.filter((e) => e.has_interactions).length,
    },
    sources: ["NIH RxNav/RxNorm", "OpenFDA Drug Labeling API"],
  };
}
