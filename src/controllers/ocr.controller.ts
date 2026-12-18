import { Request, Response } from "express";
import { asyncHandler } from "../middleware/error.middleware";
import { AppError } from "../utils/AppError";
import { extractPrescriptionFromDocument } from "../services/clinical/prescription.service";
import { extractMedicalTestsFromDocument } from "../services/clinical/medicalTest.service";

export const extractPrescriptionsEndpoint = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.file) {
      throw AppError.create(400, "No file uploaded");
    }

    const { prescriptions, provider } = await extractPrescriptionFromDocument(
      req.file.buffer,
      req.file.mimetype
    );

    if (prescriptions.length === 0) {
      res.status(400).json({
        error: "No medicines detected in the prescription.",
        prescriptions: [],
        provider,
      });
      return;
    }

    res.status(200).json({ prescriptions, provider });
  }
);

export const extractMedicalTestsEndpoint = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.file) {
      throw AppError.create(400, "No file uploaded");
    }

    const { medical_tests, provider } = await extractMedicalTestsFromDocument(
      req.file.buffer,
      req.file.mimetype,
      req.user?.userId
    );

    res.status(200).json({ medical_tests, provider });
  }
);
