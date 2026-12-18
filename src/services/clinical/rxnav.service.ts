import { logger } from "../../utils/logger";

const RXNAV_BASE = "https://rxnav.nlm.nih.gov/REST";

export interface NormalizedDrug {
  original: string;
  rxcui: string | null;
  normalizedName: string;
  ingredients: string[];
}

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs = 5000
): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Normalizes a brand or generic drug name using the free NIH RxNav / RxNorm API
 * so brand names (e.g., "Advil", "Lipitor") resolve to active ingredients ("Ibuprofen", "Atorvastatin").
 */
export async function normalizeDrugName(
  drugName: string
): Promise<NormalizedDrug> {
  const clean = drugName.trim();
  const fallback: NormalizedDrug = {
    original: clean,
    rxcui: null,
    normalizedName: clean,
    ingredients: [clean],
  };

  if (!clean) return fallback;

  try {
    // Step 1: Approximate match to get RxCUI
    const approxUrl = `${RXNAV_BASE}/approximateTerm.json?term=${encodeURIComponent(clean)}&maxEntries=1`;
    const approxData = await fetchJsonWithTimeout<{
      approximateGroup?: {
        candidate?: Array<{ rxcui?: string; name?: string }>;
      };
    }>(approxUrl);

    const candidate = approxData?.approximateGroup?.candidate?.[0];
    const rxcui = candidate?.rxcui ?? null;

    if (!rxcui) {
      return fallback;
    }

    // Step 2: Resolve active ingredients (tty=IN) for the RxCUI
    const relatedUrl = `${RXNAV_BASE}/rxcui/${encodeURIComponent(rxcui)}/related.json?tty=IN`;
    const relatedData = await fetchJsonWithTimeout<{
      relatedGroup?: {
        conceptGroup?: Array<{
          conceptProperties?: Array<{ name?: string }>;
        }>;
      };
    }>(relatedUrl);

    const ingredientNames = new Set<string>();
    for (const group of relatedData?.relatedGroup?.conceptGroup ?? []) {
      for (const prop of group.conceptProperties ?? []) {
        if (prop.name) {
          ingredientNames.add(prop.name);
        }
      }
    }

    const ingredients =
      ingredientNames.size > 0
        ? Array.from(ingredientNames)
        : [candidate?.name || clean];

    return {
      original: clean,
      rxcui,
      normalizedName: ingredients[0] || clean,
      ingredients,
    };
  } catch (error) {
    logger.warn("RxNav normalization failed; falling back to raw drug name", {
      drugName: clean,
      error: error instanceof Error ? error.message : String(error),
    });
    return fallback;
  }
}
