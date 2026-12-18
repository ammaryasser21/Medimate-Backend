import { NextFunction, Request, Response } from "express";
import { AppError } from "../utils/AppError";

export function requireRole(...roles: Array<"User" | "Admin">) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(AppError.create(401, "Authentication required"));
    }
    if (!roles.includes(req.user.Role)) {
      return next(
        AppError.create(403, "You do not have permission to perform this action")
      );
    }
    return next();
  };
}
