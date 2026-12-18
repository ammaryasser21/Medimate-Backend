import rateLimit from "express-rate-limit";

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
  windowMs: 60 * 1000, // 1 minute
  limit: isTest ? 1000 : 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    error: "Rate limit exceeded for AI endpoints. Please wait a moment and try again.",
  },
});
