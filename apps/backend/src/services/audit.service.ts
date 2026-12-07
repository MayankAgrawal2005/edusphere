import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';

export async function recordAuditLog(params: {
  actorId?: string;
  action: string;
  entityType: string;
  entityId?: string;
  requestId?: string;
  ipAddress?: string;
  details?: Record<string, unknown>;
  tx?: Prisma.TransactionClient;
}): Promise<void> {
  const client = params.tx ?? prisma;
  await client.auditLog.create({
    data: {
      actorId: params.actorId,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      requestId: params.requestId,
      ipAddress: params.ipAddress,
      detailsJson: (params.details ?? {}) as Prisma.InputJsonValue,
    },
  });
}
