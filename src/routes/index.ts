import { Router } from "express";
import authRoutes from "./auth.routes";
import userRoutes from "./user.routes";
import historyRoutes from "./history.routes";
import clinicalRoutes from "./clinical.routes";
import { isDbConnected } from "../config/db";
import { getAiProvidersStatus } from "../services/ai/ai.provider";

const router = Router();

const healthHandler = (_req: unknown, res: { status: (code: number) => { json: (body: unknown) => void } }) => {
  res.status(200).json({
    status: "ok",
    service: "medimate-api",
    version: "2.0.0",
    database: isDbConnected() ? "connected" : "idle",
    aiProviders: getAiProvidersStatus(),
    timestamp: new Date().toISOString(),
  });
};

router.get("/", healthHandler);
router.get("/health", healthHandler);
router.get("/api/test", (_req, res) => {
  res.status(200).json({ message: "Server is running correctly!" });
});

// Account & Patient Medical History API (NEXT_PUBLIC_AUTH_API_URL -> .../api)
router.use("/api", authRoutes);
router.use("/api/users", userRoutes);
router.use("/api/history", historyRoutes);

// Clinical AI & Medicine Guide API (NEXT_PUBLIC_API_URL & NEXT_PUBLIC_MEDICINE_API_URL)
router.use("/", clinicalRoutes);

export default router;
