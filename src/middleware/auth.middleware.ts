import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { requireJwtSecret } from "../config/env";
import { AppError } from "../utils/AppError";

export interface AuthenticatedUser {
  userId: string;
  email: string;
  Role: "User" | "Admin";
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

interface JwtPayload {
  userId: string;
  email: string;
  Role: "User" | "Admin";
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return null;
  }
  const token = header.slice(7).trim();
  return token || null;
}

/**
 * Requires a valid JWT Bearer token. Rejects with 401 if missing or invalid.
 */
export function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const token = extractBearerToken(req);
  if (!token) {
    return next(AppError.create(401, "Authentication required"));
  }

  try {
    const decoded = jwt.verify(token, requireJwtSecret()) as JwtPayload;
    if (!decoded.userId || !decoded.email) {
      return next(AppError.create(401, "Invalid token payload"));
    }
    req.user = {
      userId: decoded.userId,
      email: decoded.email,
      Role: decoded.Role === "Admin" ? "Admin" : "User",
    };
    return next();
  } catch {
    return next(AppError.create(401, "Invalid or expired token"));
  }
}

/**
 * Attaches `req.user` if a valid Bearer token is provided; continues anonymously otherwise.
 * Used by clinical endpoints so logged-in users automatically get personalized context/trends
 * while keeping unauthenticated frontend calls working seamlessly.
 */
export function optionalAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const token = extractBearerToken(req);
  if (!token) {
    return next();
  }

  try {
    const decoded = jwt.verify(token, requireJwtSecret()) as JwtPayload;
    if (decoded.userId && decoded.email) {
      req.user = {
        userId: decoded.userId,
        email: decoded.email,
        Role: decoded.Role === "Admin" ? "Admin" : "User",
      };
    }
  } catch {
    // Ignore invalid optional token and proceed as anonymous
  }

  return next();
}
