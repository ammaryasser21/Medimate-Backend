import { Router } from "express";
import {
  chatEndpoint,
  recommendationsEndpoint,
} from "../controllers/chat.controller";
import {
  extractMedicalTestsEndpoint,
  extractPrescriptionsEndpoint,
} from "../controllers/ocr.controller";
import {
  autocompleteMedicinesEndpoint,
  drugInteractionsEndpoint,
  getMedicinesEndpoint,
} from "../controllers/medicine.controller";
import { optionalAuth, requireAuth } from "../middleware/auth.middleware";
import { documentUpload } from "../middleware/upload.middleware";
import { aiRateLimiter } from "../middleware/rateLimit.middleware";
import { validate } from "../middleware/validate.middleware";
import {
  autocompleteQuerySchema,
  chatRequestSchema,
  drugInteractionsRequestSchema,
  medicinesQuerySchema,
  recommendationsRequestSchema,
} from "../schemas/clinical.schema";

const router = Router();

// AI Medical Chatbot
router.post(
  "/chat",
  aiRateLimiter,
  optionalAuth,
  validate(chatRequestSchema),
  chatEndpoint
);

// Multimodal OCR: Prescriptions & Medical Lab Tests
router.post(
  "/extract-prescriptions",
  aiRateLimiter,
  optionalAuth,
  documentUpload.single("file"),
  extractPrescriptionsEndpoint
);

router.post(
  "/extract-medical-tests",
  aiRateLimiter,
  optionalAuth,
  documentUpload.single("file"),
  extractMedicalTestsEndpoint
);

// Clinical Drug Interaction Checker (RxNorm + OpenFDA + optional AI severity summary)
router.post(
  "/drug-interactions",
  aiRateLimiter,
  optionalAuth,
  validate(drugInteractionsRequestSchema),
  drugInteractionsEndpoint
);

// Medicine Guide & NIH Clinical Tables Autocomplete (mounted at both /medicines and /api/medicines)
router.get(
  "/medicines",
  validate(medicinesQuerySchema, "query"),
  getMedicinesEndpoint
);
router.get(
  "/api/medicines",
  validate(medicinesQuerySchema, "query"),
  getMedicinesEndpoint
);

router.get(
  "/medicines/autocomplete",
  validate(autocompleteQuerySchema, "query"),
  autocompleteMedicinesEndpoint
);
router.get(
  "/api/medicines/autocomplete",
  validate(autocompleteQuerySchema, "query"),
  autocompleteMedicinesEndpoint
);

// Personalized Health Recommendations
router.post(
  "/recommendations",
  aiRateLimiter,
  requireAuth,
  validate(recommendationsRequestSchema),
  recommendationsEndpoint
);

export default router;
