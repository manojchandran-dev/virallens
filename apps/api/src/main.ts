import "./config/loadDotenv.js";
import { loadEnv } from "./config/env.js";
import { createApp } from "./app.js";
import { buildContainer } from "./container.js";
import { createDatabase } from "./shared/db.js";
import { createLogger } from "./shared/logger.js";

const env = loadEnv(); // fails fast on invalid configuration
const logger = createLogger(env.LOG_LEVEL, env.NODE_ENV === "development");
const db = createDatabase(env.DATABASE_URL);
const container = buildContainer(env, logger, db);
const app = createApp(container);

const server = app.listen(env.PORT, () => logger.info({ port: env.PORT, ai: env.AI_PROVIDER }, "api listening"));
if (env.WORKER_ENABLED) container.worker.start();

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, "shutting down");
  server.close();
  await container.worker.stop();
  await db.disconnect();
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
