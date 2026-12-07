import { Prisma } from '@prisma/client';
import { Worker } from 'bullmq';
import { prisma } from '../config/prisma';
import { logger } from '../config/logger';
import { getRedisClient, OUTBOX_QUEUE_NAME, closeRedis } from '../config/redis';
import { deliverTransactionalEmail, EmailSendPayload } from '../integrations/brevo.email';

let isRunning = false;

export async function processSingleOutboxEvent(outboxId: string): Promise<boolean> {
  const claimed = await prisma.outboxEvent.updateMany({
    where: { id: outboxId, status: 'PENDING' },
    data: { status: 'PROCESSING' },
  });
  if (claimed.count === 0) return false;

  const ev = await prisma.outboxEvent.findUnique({ where: { id: outboxId } });
  if (!ev) return false;

  try {
    if (ev.eventType === 'EMAIL_SEND') {
      await deliverTransactionalEmail(ev.payloadJson as unknown as EmailSendPayload);
    }
    await prisma.outboxEvent.update({
      where: { id: ev.id },
      data: { status: 'COMPLETED', processedAt: new Date(), lastError: null },
    });
    return true;
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : 'Unknown worker error';
    const nextAttempts = ev.attempts + 1;
    if (nextAttempts >= ev.maxAttempts) {
      await prisma.$transaction([
        prisma.outboxEvent.update({
          where: { id: ev.id },
          data: { status: 'DEAD_LETTER', attempts: nextAttempts, lastError: errorMessage },
        }),
        prisma.failedJob.create({
          data: {
            jobName: ev.eventType,
            outboxEventId: ev.id,
            payloadJson: ev.payloadJson as Prisma.InputJsonValue,
            errorMessage,
            attempts: nextAttempts,
            canRetry: true,
          },
        }),
      ]);
    } else {
      const backoffMs = Math.pow(2, nextAttempts) * 15_000;
      await prisma.outboxEvent.update({
        where: { id: ev.id },
        data: {
          status: 'PENDING',
          attempts: nextAttempts,
          nextRunAt: new Date(Date.now() + backoffMs),
          lastError: errorMessage,
        },
      });
    }
    logger.warn({ outboxId: ev.id, eventType: ev.eventType, errorMessage }, 'Outbox job failed');
    return false;
  }
}

export async function drainPendingOutboxEvents(batchSize = 10): Promise<number> {
  if (isRunning) return 0;
  isRunning = true;
  let processed = 0;

  try {
    const now = new Date();
    const events = await prisma.outboxEvent.findMany({
      where: {
        status: 'PENDING',
        nextRunAt: { lte: now },
      },
      orderBy: { createdAt: 'asc' },
      take: batchSize,
      select: { id: true },
    });

    for (const ev of events) {
      if (await processSingleOutboxEvent(ev.id)) {
        processed++;
      }
    }
  } finally {
    isRunning = false;
  }

  return processed;
}

if (require.main === module) {
  logger.info('Starting EduSphere Outbox & BullMQ Worker...');
  const redis = getRedisClient();
  let bullWorker: Worker | null = null;

  if (redis) {
    bullWorker = new Worker(
      OUTBOX_QUEUE_NAME,
      async (job) => {
        const outboxEventId = (job.data as { outboxEventId?: string })?.outboxEventId;
        if (outboxEventId) {
          await processSingleOutboxEvent(outboxEventId);
        }
      },
      {
        connection: redis,
        prefix: 'edusphere:',
        concurrency: 2,
        stalledInterval: 60_000,
        drainDelay: 30,
      }
    );
    bullWorker.on('error', (err) => {
      logger.warn({ err: err.message }, 'BullMQ worker error');
    });
  }

  // Periodic recovery drain for PostgreSQL OutboxEvent records
  drainPendingOutboxEvents(10).catch(() => {});
  const timer = setInterval(() => {
    drainPendingOutboxEvents(10).catch((err) => {
      logger.error({ err }, 'Outbox drain cycle error');
    });
  }, 60_000);

  const shutdown = async () => {
    clearInterval(timer);
    if (bullWorker) await bullWorker.close().catch(() => {});
    await closeRedis();
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown());
  process.on('SIGINT', () => void shutdown());
}
