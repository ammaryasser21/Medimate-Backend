import { NextFunction, Request, Response } from "express";
import rateLimit from "express-rate-limit";
import { connectDB } from "../config/db";
import { RateLimitBucket } from "../models/rateLimit.model";
import { logger } from "../utils/logger";

const isTest = process.env.NODE_ENV === "test";

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: isTest ? 1000 : 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    Status: "Failed",
    message: "Too many authentication attempts. Please try again later.",
  },
});

export const aiRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute in-memory fast guard
  limit: isTest ? 1000 : Number(process.env.AI_RATE_LIMIT_PER_MIN || 10),
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    error:
      "Rate limit exceeded for AI endpoints. Please wait a minute and try again.",
    Status: "Failed",
    message:
      "Rate limit exceeded for AI endpoints. Please wait a minute and try again.",
  },
});

function getClientIp(req: Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return req.ip || req.socket.remoteAddress || "unknown";
}

async function incrementBucket(
  key: string,
  windowMs: number
): Promise<{ count: number; resetAt: Date }> {
  const now = new Date();
  const bucketStart = Math.floor(now.getTime() / windowMs) * windowMs;
  const resetAt = new Date(bucketStart + windowMs);
  const fullKey = `${key}:${bucketStart}`;

  const doc = await RateLimitBucket.findOneAndUpdate(
    { key: fullKey },
    {
      $inc: { count: 1 },
      $setOnInsert: { expiresAt: resetAt },
    },
    { upsert: true, new: true }
  ).lean();

  return { count: doc?.count ?? 1, resetAt };
}

/**
 * Persistent MongoDB-backed rate limiter for AI endpoints.
 * Survives Vercel Serverless cold starts and enforces BOTH per-minute burst caps
 * and per-24h daily caps keyed by userId (when authenticated) AND client IP.
 */
export async function persistentAiRateLimiter(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (isTest) {
    return next();
  }

  const perMinLimit = Math.max(
    1,
    Number(process.env.AI_RATE_LIMIT_PER_MIN || 10)
  );
  const perDayLimit = Math.max(
    1,
    Number(process.env.AI_RATE_LIMIT_PER_DAY || 60)
  );

  const ip = getClientIp(req);
  const identityKey = req.user?.userId ? `user:${req.user.userId}` : `ip:${ip}`;
  const ipKey = `ip:${ip}`;

  try {
    await connectDB();

    const [minBucket, dayBucket, ipDayBucket] = await Promise.all([
      incrementBucket(`ai:min:${identityKey}`, 60 * 1000),
      incrementBucket(`ai:day:${identityKey}`, 24 * 60 * 60 * 1000),
      identityKey !== ipKey
        ? incrementBucket(`ai:ipday:${ipKey}`, 24 * 60 * 60 * 1000)
        : Promise.resolve(null),
    ]);

    res.setHeader("X-RateLimit-Limit-Minute", String(perMinLimit));
    res.setHeader(
      "X-RateLimit-Remaining-Minute",
      String(Math.max(0, perMinLimit - minBucket.count))
    );
    res.setHeader("X-RateLimit-Limit-Day", String(perDayLimit));
    res.setHeader(
      "X-RateLimit-Remaining-Day",
      String(Math.max(0, perDayLimit - dayBucket.count))
    );

    if (minBucket.count > perMinLimit) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((minBucket.resetAt.getTime() - Date.now()) / 1000)
      );
      res.setHeader("Retry-After", String(retryAfterSec));
      res.status(429).json({
        error: `Too many AI requests. Limit is ${perMinLimit} requests per minute. Try again in ${retryAfterSec}s.`,
        Status: "Failed",
        message: `Too many AI requests. Try again in ${retryAfterSec}s.`,
      });
      return;
    }

    // IP daily cap is 2x user daily cap to allow multiple legitimate users on shared Wi-Fi while stopping abuse
    const ipDailyMax = perDayLimit * 2;
    if (
      dayBucket.count > perDayLimit ||
      (ipDayBucket && ipDayBucket.count > ipDailyMax)
    ) {
      res.status(429).json({
        error: `Daily AI request limit reached (${perDayLimit}/day). Please try again tomorrow.`,
        Status: "Failed",
        message: `Daily AI request limit reached (${perDayLimit}/day). Please try again tomorrow.`,
      });
      return;
    }

    return next();
  } catch (err) {
    // Non-fatal fallback: in-memory aiRateLimiter still protects this instance
    logger.warn("Persistent AI rate limit check skipped due to DB error", {
      error: err instanceof Error ? err.message : String(err),
    });
    return next();
  }
}
