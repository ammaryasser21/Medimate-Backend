import { Request, Response } from "express";
import { History } from "../models/history.model";
import { connectDB } from "../config/db";
import { AppError } from "../utils/AppError";
import { asyncHandler } from "../middleware/error.middleware";

function formatHistoryItem(item: {
  _id: unknown;
  type: string;
  fileName: string;
  uploadedAt: Date;
  results: unknown;
}) {
  return {
    id: item._id,
    type: item.type,
    fileName: item.fileName,
    uploadedAt: item.uploadedAt,
    results: item.results,
  };
}

export const savePrescription = asyncHandler(
  async (req: Request, res: Response) => {
    await connectDB();
    const { fileName, results } = req.body;

    const history = await History.create({
      userId: req.user!.userId,
      type: "prescription",
      fileName,
      results: {
        medicines: results.medicines || [],
      },
    });

    res.status(200).json({
      success: true,
      data: formatHistoryItem(history),
      message: "Prescription saved successfully",
    });
  }
);

export const saveMedicalTest = asyncHandler(
  async (req: Request, res: Response) => {
    await connectDB();
    const { fileName, results } = req.body;

    const history = await History.create({
      userId: req.user!.userId,
      type: "medical-test",
      fileName,
      results: {
        tests: results.tests || [],
      },
    });

    res.status(200).json({
      success: true,
      data: formatHistoryItem(history),
      message: "Medical test saved successfully",
    });
  }
);

export const getAllHistory = asyncHandler(
  async (req: Request, res: Response) => {
    await connectDB();
    const { type, limit = 50, offset = 0 } = req.query as unknown as {
      type?: "prescription" | "medical-test";
      limit: number;
      offset: number;
    };

    const query: Record<string, unknown> = { userId: req.user!.userId };
    if (type) {
      query.type = type;
    }

    const [total, items] = await Promise.all([
      History.countDocuments(query),
      History.find(query)
        .sort({ uploadedAt: -1 })
        .limit(limit)
        .skip(offset)
        .select("-__v")
        .lean(),
    ]);

    res.status(200).json({
      success: true,
      data: items.map(formatHistoryItem),
      message: "History retrieved successfully",
      pagination: {
        total,
        limit,
        offset,
        hasMore: total > offset + items.length,
      },
    });
  }
);

export const getPrescriptionHistory = asyncHandler(
  async (req: Request, res: Response) => {
    await connectDB();
    const { limit = 50, offset = 0 } = req.query as unknown as {
      limit: number;
      offset: number;
    };

    const query = { userId: req.user!.userId, type: "prescription" as const };
    const [total, items] = await Promise.all([
      History.countDocuments(query),
      History.find(query)
        .sort({ uploadedAt: -1 })
        .limit(limit)
        .skip(offset)
        .select("-__v")
        .lean(),
    ]);

    res.status(200).json({
      success: true,
      data: items.map(formatHistoryItem),
      message: "Prescription history retrieved successfully",
      pagination: {
        total,
        limit,
        offset,
        hasMore: total > offset + items.length,
      },
    });
  }
);

export const getMedicalTestHistory = asyncHandler(
  async (req: Request, res: Response) => {
    await connectDB();
    const { limit = 50, offset = 0 } = req.query as unknown as {
      limit: number;
      offset: number;
    };

    const query = { userId: req.user!.userId, type: "medical-test" as const };
    const [total, items] = await Promise.all([
      History.countDocuments(query),
      History.find(query)
        .sort({ uploadedAt: -1 })
        .limit(limit)
        .skip(offset)
        .select("-__v")
        .lean(),
    ]);

    res.status(200).json({
      success: true,
      data: items.map(formatHistoryItem),
      message: "Medical test history retrieved successfully",
      pagination: {
        total,
        limit,
        offset,
        hasMore: total > offset + items.length,
      },
    });
  }
);

export const deleteHistoryItem = asyncHandler(
  async (req: Request, res: Response) => {
    await connectDB();
    const id = String(req.params.id);

    const history = await History.findById(id);
    if (!history) {
      throw AppError.create(404, "History item not found");
    }

    if (history.userId.toString() !== req.user!.userId) {
      throw AppError.create(403, "You can only delete your own history items");
    }

    await History.findByIdAndDelete(id);

    res.status(200).json({
      success: true,
      message: "History item deleted successfully",
    });
  }
);
