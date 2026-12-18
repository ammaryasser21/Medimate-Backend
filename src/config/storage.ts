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

const MAX_INLINE_FALLBACK_BYTES = 1 * 1024 * 1024; // 1 MB safe fallback cap

/**
 * Uploads a user profile image to Vercel Blob (public store).
 * If Vercel Blob is unavailable or configured as a Private store, safely falls back to a
 * compact inline Data URI for images <= 1 MB so avatar uploads never break with 500.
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
  const blobToken = process.env.BLOB_READ_WRITE_TOKEN?.trim();

  if (blobToken) {
    try {
      const blob = await put(pathname, file.buffer, {
        access: "public",
        contentType: file.mimetype,
        token: blobToken,
      });
      return { url: blob.url, pathname: blob.pathname };
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      logger.warn(
        "Vercel Blob public upload failed (ensure Blob store is set to Public); attempting inline fallback",
        { error: errMsg }
      );

      if (file.buffer.length > MAX_INLINE_FALLBACK_BYTES) {
        throw AppError.create(
          502,
          "Avatar upload failed on Vercel Blob (verify your Blob store uses Public access) and file exceeds 1 MB fallback limit."
        );
      }
    }
  } else if (
    process.env.NODE_ENV === "production" &&
    file.buffer.length > MAX_INLINE_FALLBACK_BYTES
  ) {
    throw AppError.create(
      503,
      "Avatar storage is not configured. Set BLOB_READ_WRITE_TOKEN (Public store) in Vercel."
    );
  }

  const dataUri = `data:${file.mimetype};base64,${file.buffer.toString("base64")}`;
  return { url: dataUri, pathname };
}

/**
 * Best-effort cleanup of an old Vercel Blob avatar URL when a user replaces their image.
 */
export async function deleteProfileAvatarIfBlob(
  imageUrl?: string
): Promise<void> {
  const blobToken = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (!imageUrl || !blobToken) return;
  if (!imageUrl.includes(".public.blob.vercel-storage.com")) return;

  try {
    await del(imageUrl, { token: blobToken });
  } catch (error) {
    logger.warn("Failed to delete previous blob avatar", {
      imageUrl,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
