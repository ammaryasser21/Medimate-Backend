import { NextFunction, Request, Response } from "express";
import multer from "multer";
import mongoose from "mongoose";
import { AppError } from "../utils/AppError";
import { logger } from "../utils/logger";

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const isClinicalPath =
    req.path.startsWith("/chat") ||
    req.path.startsWith("/extract-") ||
    req.path.startsWith("/drug-interactions") ||
    req.path.startsWith("/medicines") ||
    req.path.startsWith("/recommendations");

  const sendError = (statusCode: number, message: string, details?: unknown) => {
    if (isClinicalPath) {
      res.status(statusCode).json({
        error: message,
        Status: "Failed",
        message,
        ...(details && process.env.NODE_ENV !== "production" ? { details } : {}),
      });
      return;
    }

    res.status(statusCode).json({
      Status: "Failed",
      message,
      ...(details && process.env.NODE_ENV !== "production" ? { details } : {}),
    });
  };

  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error(err.message, { path: req.path, statusCode: err.statusCode });
    }
    sendError(err.statusCode, err.message, err.details);
    return;
  }

  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      sendError(
        413,
        "File is too large. Maximum supported upload size is 4 MB."
      );
      return;
    }
    sendError(400, err.message);
    return;
  }

  if (err instanceof mongoose.Error.CastError) {
    sendError(400, `Invalid identifier for ${err.path}`);
    return;
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const firstMsg =
      Object.values(err.errors)[0]?.message || "Validation failed";
    sendError(400, firstMsg);
    return;
  }

  const mongoDuplicate = err as { code?: number; keyValue?: Record<string, unknown> };
  if (mongoDuplicate?.code === 11000) {
    const field = Object.keys(mongoDuplicate.keyValue || {})[0] || "field";
    sendError(400, `${field} already exists`);
    return;
  }

  logger.error("Unhandled server error", {
    path: req.path,
    method: req.method,
    error: err instanceof Error ? err.message : String(err),
    stack: err instanceof Error ? err.stack : undefined,
  });

  sendError(500, "Internal server error");
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
