import { createApp } from './app';
import { env, getMissingEnvReport } from './config/env';
import { logger } from './config/logger';
import { disconnectPrisma } from './config/prisma';
import { drainPendingOutboxEvents } from './jobs/worker';

const missingReport = getMissingEnvReport();
if (missingReport.requiredForRuntime.length > 0) {
  logger.warn(
    { missingEnvVars: missingReport.requiredForRuntime },
    'Missing required environment variables (names only)'
  );
}

const app = createApp();
const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'EduSphere backend listening');
});

// Cost-conscious bounded outbox drainer (runs periodically when service is awake)
const outboxInterval = setInterval(() => {
  if (env.DATABASE_URL) {
    drainPendingOutboxEvents(5).catch((err) => {
      logger.warn({ err: err instanceof Error ? err.message : 'unknown' }, 'Outbox drain skipped');
    });
  }
}, 30_000);

const shutdown = async (signal: string) => {
  logger.info({ signal }, 'Shutting down EduSphere backend gracefully...');
  clearInterval(outboxInterval);
  server.close(async () => {
    await disconnectPrisma();
    process.exit(0);
  });
};

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
