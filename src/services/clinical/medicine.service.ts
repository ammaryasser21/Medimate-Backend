import { MedicineCatalog } from "../../models/medicine.model";
import { connectDB } from "../../config/db";
import { searchClinicalDrugs } from "./clinicalTables.service";
import { logger } from "../../utils/logger";

export interface MedicineGuideQuery {
  page: number;
  limit: number;
  search: string;
  classes: string;
  uses: string;
}

export interface MedicineGuideResponse {
  medicines: Array<{
    id: number;
    NAME: string;
    CLASS: string[];
    Uses: string[];
    SIDEEFFECT: string[];
  }>;
  totalPages: number;
  totalItems: number;
  classes: string[];
  uses: string[];
}

// Lightweight module-level cache for facet lists (invalidates every 15 min)
let cachedFacets: {
  classes: string[];
  uses: string[];
  expiresAt: number;
} | null = null;

async function getDistinctFacets(): Promise<{
  classes: string[];
  uses: string[];
}> {
  if (cachedFacets && cachedFacets.expiresAt > Date.now()) {
    return { classes: cachedFacets.classes, uses: cachedFacets.uses };
  }

  const [rawClasses, rawUses] = await Promise.all([
    MedicineCatalog.distinct("classes"),
    MedicineCatalog.distinct("uses"),
  ]);

  const classes = (rawClasses as string[]).filter(Boolean).sort();
  const uses = (rawUses as string[]).filter(Boolean).sort();

  cachedFacets = {
    classes,
    uses,
    expiresAt: Date.now() + 15 * 60 * 1000,
  };

  return { classes, uses };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Serves paginated, filterable medicines from MongoDB (with fast indexes instead of 248k RAM scan).
 * If a search yields no local DB results, falls back to the free NIH NLM Clinical Tables API.
 */
export async function queryMedicinesCatalog(
  params: MedicineGuideQuery
): Promise<MedicineGuideResponse> {
  const { page, limit, search, classes, uses } = params;

  try {
    await connectDB();
  } catch (err) {
    logger.warn("MongoDB unavailable for /medicines; falling back to NIH Clinical Tables", {
      error: err instanceof Error ? err.message : String(err),
    });
    const nlmMatches = await searchClinicalDrugs(search || "a", limit);
    return {
      medicines: nlmMatches.map((item, idx) => ({
        id: idx + 1,
        NAME: item.name,
        CLASS: ["Clinical Drug (NIH RxTerms)"],
        Uses:
          item.strengths && item.strengths.length > 0
            ? [`Available forms: ${item.strengths.join(", ")}`]
            : ["Consult prescribing information"],
        SIDEEFFECT: ["Refer to official FDA label or pharmacist guidance"],
      })),
      totalPages: nlmMatches.length > 0 ? 1 : 0,
      totalItems: nlmMatches.length,
      classes: [],
      uses: [],
    };
  }

  const selectedClasses = classes
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);
  const selectedUses = uses
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean);

  const filter: Record<string, unknown> = {};

  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ name: regex }, { genericName: regex }, { uses: regex }];
  }

  if (selectedClasses.length > 0) {
    filter.classes = { $in: selectedClasses };
  }

  if (selectedUses.length > 0) {
    filter.uses = { $in: selectedUses };
  }

  const skip = (page - 1) * limit;

  const [totalItems, docs, facets] = await Promise.all([
    MedicineCatalog.countDocuments(filter),
    MedicineCatalog.find(filter)
      .sort({ name: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    getDistinctFacets(),
  ]);

  // Live NIH Clinical Tables fallback if searching for a drug not yet seeded in MongoDB
  if (totalItems === 0 && search) {
    const nlmMatches = await searchClinicalDrugs(search, limit);
    if (nlmMatches.length > 0) {
      return {
        medicines: nlmMatches.map((item, idx) => ({
          id: idx + 1,
          NAME: item.name,
          CLASS: ["Clinical Drug (NIH RxTerms)"],
          Uses:
            item.strengths && item.strengths.length > 0
              ? [`Available forms: ${item.strengths.join(", ")}`]
              : ["Consult prescribing information"],
          SIDEEFFECT: ["Refer to official FDA label or pharmacist guidance"],
        })),
        totalPages: 1,
        totalItems: nlmMatches.length,
        classes: facets.classes,
        uses: facets.uses,
      };
    }
  }

  const totalPages = Math.max(1, Math.ceil(totalItems / limit));

  return {
    medicines: docs.map((med, idx) => ({
      id: skip + idx + 1,
      NAME: med.name,
      CLASS: med.classes ?? [],
      Uses: med.uses ?? [],
      SIDEEFFECT: med.sideEffects ?? [],
    })),
    totalPages: totalItems === 0 ? 0 : totalPages,
    totalItems,
    classes: facets.classes,
    uses: facets.uses,
  };
}
