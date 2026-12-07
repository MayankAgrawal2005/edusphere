import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { logger } from '../config/logger';
import { deliverTransactionalEmail, EmailSendPayload } from '../integrations/brevo.email';

let isRunning = false;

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
    });

    for (const ev of events) {
      // Safe atomic claim
      const claimed = await prisma.outboxEvent.updateMany({
        where: { id: ev.id, status: 'PENDING' },
        data: { status: 'PROCESSING' },
      });
      if (claimed.count === 0) continue;

      try {
        if (ev.eventType === 'EMAIL_SEND') {
          await deliverTransactionalEmail(ev.payloadJson as unknown as EmailSendPayload);
        }
        await prisma.outboxEvent.update({
          where: { id: ev.id },
          data: { status: 'COMPLETED', processedAt: new Date(), lastError: null },
        });
        processed++;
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
      }
    }
  } finally {
    isRunning = false;
  }

  return processed;
}

if (require.main === module) {
  logger.info('Starting EduSphere Outbox Worker...');
  const timer = setInterval(() => {
    drainPendingOutboxEvents(10).catch((err) => {
      logger.error({ err }, 'Outbox drain cycle error');
    });
  }, 15_000);

  const shutdown = async () => {
    clearInterval(timer);
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}
