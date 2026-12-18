import { Router } from "express";
import mongoose from "mongoose";
import authRoutes from "./auth.routes";
import userRoutes from "./user.routes";
import historyRoutes from "./history.routes";
import clinicalRoutes from "./clinical.routes";
import { connectDB, isDbConnected } from "../config/db";
import { MedicineCatalog } from "../models/medicine.model";
import { getAiProvidersStatus } from "../services/ai/ai.provider";
import { asyncHandler } from "../middleware/error.middleware";
import { AppError } from "../utils/AppError";

const router = Router();

const healthHandler = (
  _req: unknown,
  res: { status: (code: number) => { json: (body: unknown) => void } }
) => {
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

/**
 * Lightweight keep-alive endpoint invoked daily by Vercel Schedules (or external uptime monitors)
 * so MongoDB Atlas M0 free tier always registers activity and never auto-pauses.
 */
router.get(
  "/api/keepalive",
  asyncHandler(async (req, res) => {
    const cronSecret = process.env.CRON_SECRET;
    if (cronSecret && req.headers.authorization !== `Bearer ${cronSecret}`) {
      throw AppError.create(401, "Unauthorized keepalive request");
    }

    const startedAt = Date.now();
    await connectDB();
    await mongoose.connection.db?.admin().ping();
    const medicinesCount = await MedicineCatalog.estimatedDocumentCount();

    res.status(200).json({
      status: "ok",
      database: "connected",
      medicinesCount,
      latencyMs: Date.now() - startedAt,
      timestamp: new Date().toISOString(),
    });
  })
);

// Account & Patient Medical History API (NEXT_PUBLIC_AUTH_API_URL -> .../api)
router.use("/api", authRoutes);
router.use("/api/users", userRoutes);
router.use("/api/history", historyRoutes);

// Clinical AI & Medicine Guide API (NEXT_PUBLIC_API_URL & NEXT_PUBLIC_MEDICINE_API_URL)
router.use("/", clinicalRoutes);

export default router;
