import { Request, Response } from "express";
import { asyncHandler } from "../middleware/error.middleware";
import { checkDrugInteractions } from "../services/clinical/openfda.service";
import { queryMedicinesCatalog } from "../services/clinical/medicine.service";
import { searchClinicalDrugs } from "../services/clinical/clinicalTables.service";

export const drugInteractionsEndpoint = asyncHandler(
  async (req: Request, res: Response) => {
    const { primary_drug, related_drugs } = req.body as {
      primary_drug: string;
      related_drugs: string[];
    };

    const result = await checkDrugInteractions(primary_drug, related_drugs);
    res.status(200).json(result);
  }
);

export const getMedicinesEndpoint = asyncHandler(
  async (req: Request, res: Response) => {
    const query = req.query as unknown as {
      page: number;
      limit: number;
      search: string;
      classes: string;
      uses: string;
    };

    const result = await queryMedicinesCatalog(query);
    res.status(200).json(result);
  }
);

export const autocompleteMedicinesEndpoint = asyncHandler(
  async (req: Request, res: Response) => {
    const { q, limit } = req.query as unknown as { q: string; limit: number };
    const suggestions = await searchClinicalDrugs(q, limit);
    res.status(200).json({
      query: q,
      suggestions,
    });
  }
);
