import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { logger } from '../config/logger';
import { getOutboxQueue } from '../config/redis';

export async function enqueueOutboxEvent(params: {
  eventType: string;
  dedupKey?: string;
  payload: Record<string, unknown>;
  tx?: Prisma.TransactionClient;
}): Promise<void> {
  const client = params.tx ?? prisma;
  try {
    const record = params.dedupKey
      ? await client.outboxEvent.upsert({
          where: { dedupKey: params.dedupKey },
          update: {},
          create: {
            eventType: params.eventType,
            dedupKey: params.dedupKey,
            payloadJson: params.payload as Prisma.InputJsonValue,
            status: 'PENDING',
          },
        })
      : await client.outboxEvent.create({
          data: {
            eventType: params.eventType,
            payloadJson: params.payload as Prisma.InputJsonValue,
            status: 'PENDING',
          },
        });

    // Best-effort BullMQ dispatch when Redis is configured
    const queue = getOutboxQueue();
    if (queue) {
      queue
        .add(
          params.eventType,
          { outboxEventId: record.id },
          { jobId: record.id }
        )
        .catch(() => {
          // PostgreSQL outbox retains the durable record for recovery
        });
    }
  } catch (err) {
    logger.error({ eventType: params.eventType, err }, 'Failed to enqueue outbox event');
  }
}
