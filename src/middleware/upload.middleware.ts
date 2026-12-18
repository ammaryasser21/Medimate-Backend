import multer from "multer";
import { AppError } from "../utils/AppError";

// Vercel Functions cap request payloads at 4.5 MB — keep file uploads safely <= 4 MB.
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

const IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const DOCUMENT_MIMES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const memoryStorage = multer.memoryStorage();

export const avatarUpload = multer({
  storage: memoryStorage,
  limits: { fileSize: MAX_UPLOAD_BYTES },
  fileFilter: (_req, file, cb) => {
    if (IMAGE_MIMES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(AppError.create(400, "File must be an image (JPEG, PNG, WebP, or GIF)"));
    }
  },
});

export const documentUpload = multer({
  storage: memoryStorage,
  limits: { fileSize: MAX_UPLOAD_BYTES },
  fileFilter: (_req, file, cb) => {
    if (DOCUMENT_MIMES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(
        AppError.create(
          400,
          "Unsupported file format. Allowed: PDF, JPEG, PNG, WebP"
        )
      );
    }
  },
});
