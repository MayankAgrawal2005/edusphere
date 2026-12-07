import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { logger } from '../config/logger';

export async function enqueueOutboxEvent(params: {
  eventType: string;
  dedupKey?: string;
  payload: Record<string, unknown>;
  tx?: Prisma.TransactionClient;
}): Promise<void> {
  const client = params.tx ?? prisma;
  try {
    if (params.dedupKey) {
      await client.outboxEvent.upsert({
        where: { dedupKey: params.dedupKey },
        update: {},
        create: {
          eventType: params.eventType,
          dedupKey: params.dedupKey,
          payloadJson: params.payload as Prisma.InputJsonValue,
          status: 'PENDING',
        },
      });
    } else {
      await client.outboxEvent.create({
        data: {
          eventType: params.eventType,
          payloadJson: params.payload as Prisma.InputJsonValue,
          status: 'PENDING',
        },
      });
    }
  } catch (err) {
    logger.error({ eventType: params.eventType, err }, 'Failed to enqueue outbox event');
  }
}
