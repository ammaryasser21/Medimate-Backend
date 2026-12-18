import { NextFunction, Request, Response, Router } from "express";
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
import {
  aiRateLimiter,
  persistentAiRateLimiter,
} from "../middleware/rateLimit.middleware";
import { validate } from "../middleware/validate.middleware";
import {
  autocompleteQuerySchema,
  chatRequestSchema,
  drugInteractionsRequestSchema,
  medicinesQuerySchema,
  recommendationsRequestSchema,
} from "../schemas/clinical.schema";

const router = Router();

/**
 * Enforces JWT authentication on all AI endpoints by default to protect API quotas.
 * Only relaxes to optionalAuth if ALLOW_PUBLIC_AI="true" is explicitly set in env.
 */
function aiAuthGuard(req: Request, res: Response, next: NextFunction): void {
  if (process.env.ALLOW_PUBLIC_AI === "true") {
    return optionalAuth(req, res, next);
  }
  return requireAuth(req, res, next);
}

// AI Medical Chatbot (JWT required + burst & daily rate limit)
router.post(
  "/chat",
  aiAuthGuard,
  aiRateLimiter,
  persistentAiRateLimiter,
  validate(chatRequestSchema),
  chatEndpoint
);

// Multimodal OCR: Prescriptions & Medical Lab Tests (JWT required + burst & daily rate limit)
router.post(
  "/extract-prescriptions",
  aiAuthGuard,
  aiRateLimiter,
  persistentAiRateLimiter,
  documentUpload.single("file"),
  extractPrescriptionsEndpoint
);

router.post(
  "/extract-medical-tests",
  aiAuthGuard,
  aiRateLimiter,
  persistentAiRateLimiter,
  documentUpload.single("file"),
  extractMedicalTestsEndpoint
);

// Clinical Drug Interaction Checker (JWT required + burst & daily rate limit)
router.post(
  "/drug-interactions",
  aiAuthGuard,
  aiRateLimiter,
  persistentAiRateLimiter,
  validate(drugInteractionsRequestSchema),
  drugInteractionsEndpoint
);

// Medicine Guide & NIH Clinical Tables Autocomplete (public read-only catalog, no AI quota spent)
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

// Personalized Health Recommendations (JWT required + burst & daily rate limit)
router.post(
  "/recommendations",
  requireAuth,
  aiRateLimiter,
  persistentAiRateLimiter,
  validate(recommendationsRequestSchema),
  recommendationsEndpoint
);

export default router;
