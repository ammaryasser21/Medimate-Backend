import { Router } from "express";
import {
  deleteHistoryItem,
  getAllHistory,
  getMedicalTestHistory,
  getPrescriptionHistory,
  saveMedicalTest,
  savePrescription,
} from "../controllers/history.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { validate } from "../middleware/validate.middleware";
import { objectIdParamSchema } from "../schemas/auth.schema";
import {
  historyQuerySchema,
  saveMedicalTestHistorySchema,
  savePrescriptionHistorySchema,
} from "../schemas/history.schema";

const router = Router();

router.use(requireAuth);

router.post(
  "/prescription",
  validate(savePrescriptionHistorySchema),
  savePrescription
);

router.post(
  "/medical-test",
  validate(saveMedicalTestHistorySchema),
  saveMedicalTest
);

router.get(
  "/prescription",
  validate(historyQuerySchema, "query"),
  getPrescriptionHistory
);

router.get(
  "/medical-test",
  validate(historyQuerySchema, "query"),
  getMedicalTestHistory
);

router.get("/", validate(historyQuerySchema, "query"), getAllHistory);

router.delete(
  "/:id",
  validate(objectIdParamSchema, "params"),
  deleteHistoryItem
);

export default router;
