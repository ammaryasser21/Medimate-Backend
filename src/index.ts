import { createApp } from "./app";
import { env } from "./config/env";
import { connectDB } from "./config/db";
import { logger } from "./utils/logger";

const app = createApp();

// Start HTTP listener only when running locally (Vercel wraps the default export automatically)
if (!process.env.VERCEL && process.env.NODE_ENV !== "test") {
  const startLocalServer = async () => {
    if (process.env.MONGO_URL) {
      try {
        await connectDB();
      } catch (error) {
        logger.warn("Starting server without initial MongoDB connection", {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    app.listen(env.PORT, "0.0.0.0", () => {
      logger.info(`Medimate API listening on http://localhost:${env.PORT}`);
    });
  };

  void startLocalServer();
}

export default app;
