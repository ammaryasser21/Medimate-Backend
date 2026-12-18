import { del, put } from "@vercel/blob";
import { AppError } from "../utils/AppError";
import { logger } from "../utils/logger";

export interface StoredAvatar {
  url: string;
  pathname: string;
}

const EXTENSION_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

/**
 * Uploads a user profile image to Vercel Blob (persistent across serverless invocations).
 * In local development without BLOB_READ_WRITE_TOKEN, falls back to a safe data URI
 * so developers can test without provisioning a Blob store first.
 */
export async function uploadProfileAvatar(
  userId: string,
  file: Express.Multer.File
): Promise<StoredAvatar> {
  const ext = EXTENSION_BY_MIME[file.mimetype];
  if (!ext) {
    throw AppError.create(
      400,
      "Unsupported image format. Allowed: JPEG, PNG, WebP, GIF"
    );
  }

  const pathname = `avatars/user-${userId}-${Date.now()}.${ext}`;
  const blobToken = process.env.BLOB_READ_WRITE_TOKEN;

  if (blobToken) {
    const blob = await put(pathname, file.buffer, {
      access: "public",
      contentType: file.mimetype,
      token: blobToken,
    });
    return { url: blob.url, pathname: blob.pathname };
  }

  if (process.env.NODE_ENV === "production") {
    throw AppError.create(
      503,
      "Avatar storage is not configured. Set BLOB_READ_WRITE_TOKEN in Vercel."
    );
  }

  logger.warn(
    "BLOB_READ_WRITE_TOKEN not set; returning inline data URI for local development"
  );
  const dataUri = `data:${file.mimetype};base64,${file.buffer.toString("base64")}`;
  return { url: dataUri, pathname };
}

/**
 * Best-effort cleanup of an old Vercel Blob avatar URL when a user replaces their image.
 */
export async function deleteProfileAvatarIfBlob(
  imageUrl?: string
): Promise<void> {
  if (!imageUrl || !process.env.BLOB_READ_WRITE_TOKEN) return;
  if (!imageUrl.includes(".public.blob.vercel-storage.com")) return;

  try {
    await del(imageUrl, { token: process.env.BLOB_READ_WRITE_TOKEN });
  } catch (error) {
    logger.warn("Failed to delete previous blob avatar", {
      imageUrl,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
