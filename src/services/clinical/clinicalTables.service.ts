const CLINICAL_TABLES_BASE = "https://clinicaltables.nlm.nih.gov/api";

export interface DrugSuggestion {
  name: string;
  strengths?: string[];
  source: "nlm-clinical-tables";
}

/**
 * Queries the free NIH NLM Clinical Tables RxTerms API for clinical drug autocomplete.
 */
export async function searchClinicalDrugs(
  query: string,
  limit = 10
): Promise<DrugSuggestion[]> {
  const clean = query.trim();
  if (!clean) return [];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const url = `${CLINICAL_TABLES_BASE}/rxterms/v3/search?terms=${encodeURIComponent(clean)}&ef=STRENGTHS_AND_FORMS&maxList=${limit}`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return [];

    // Clinical Tables returns: [totalCount, codeList, extraFieldsHash, displayStringsArray]
    const payload = (await res.json()) as [
      number,
      string[],
      { STRENGTHS_AND_FORMS?: string[][] } | null,
      string[][],
    ];

    const names = payload[1] ?? [];
    const strengthsMap = payload[2]?.STRENGTHS_AND_FORMS ?? [];

    return names.map((name, idx) => ({
      name,
      strengths: strengthsMap[idx]?.slice(0, 5) ?? [],
      source: "nlm-clinical-tables" as const,
    }));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}
