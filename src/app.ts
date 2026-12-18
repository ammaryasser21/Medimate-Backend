import express from "express";
import cors from "cors";
import helmet from "helmet";
import path from "path";
import { env } from "./config/env";
import routes from "./routes";
import { errorHandler } from "./middleware/error.middleware";
import { AppError } from "./utils/AppError";

export function createApp() {
  const app = express();

  // Behind Vercel reverse proxy — required for accurate rate-limit IPs
  app.set("trust proxy", 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow server-to-server, curl, Postman, and configured frontend origins
        if (!origin) return callback(null, true);
        if (
          env.corsOriginList.includes("*") ||
          env.corsOriginList.includes(origin) ||
          origin.endsWith(".vercel.app")
        ) {
          return callback(null, true);
        }
        return callback(AppError.create(403, `CORS blocked origin: ${origin}`));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: "4mb" }));
  app.use(express.urlencoded({ extended: true, limit: "4mb" }));

  // Local development static assets (on Vercel, public/ is served directly by CDN)
  if (!process.env.VERCEL) {
    app.use(express.static(path.join(process.cwd(), "public")));
  }

  app.use(routes);

  // 404 handler for unknown routes
  app.use((req, _res, next) => {
    next(AppError.create(404, `Route not found: ${req.method} ${req.originalUrl}`));
  });

  app.use(errorHandler);

  return app;
}

const app = createApp();
export default app;

