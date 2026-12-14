const app = require("./app");
const { ensureAppNoticeSchema } = require("./services/appNoticeService");
const { pool } = require("./db");
const { ensurePushSubscriptionSchema } = require("./services/pushNotificationService");
const { resumeMediaProcessing } = require('./services/mediaProcessingService');

const port = Number(process.env.PORT || 5001);

const { startUploadCleanup } = require('./services/uploadSessionLifecycle');
let cleanupTimer;
let server;

const start = async () => {
  if (!process.env.AUTH_TOKEN_SECRET) {
    throw new Error("AUTH_TOKEN_SECRET 환경변수가 필요합니다");
  }
  await ensurePushSubscriptionSchema();
  await ensureAppNoticeSchema();
  await pool.query(`ALTER TABLE media ADD COLUMN IF NOT EXISTS rotation SMALLINT NOT NULL DEFAULT 0
    CHECK (rotation IN (0, 90, 180, 270))`);
  await resumeMediaProcessing();
  server = app.listen(port, () => {
    cleanupTimer = startUploadCleanup();
    console.log(`Hotube API server listening on http://localhost:${port}`);
  });
};

start().catch(async (error) => {
  console.error("Hotube API server startup failed:", error);
  await pool.end();
  process.exit(1);
});

const shutdown = async () => {
  clearInterval(cleanupTimer);
  if (!server) {
    await pool.end();
    process.exit(0);
  }
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
