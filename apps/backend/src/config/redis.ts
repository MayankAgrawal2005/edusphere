import IORedis from 'ioredis';
import { Queue } from 'bullmq';
import { env } from './env';
import { logger } from './logger';

const KEY_PREFIX = 'edusphere:';
export const OUTBOX_QUEUE_NAME = 'edusphere-outbox';

let redisClient: IORedis | null = null;
let outboxQueue: Queue | null = null;

export function getRedisClient(): IORedis | null {
  if (!env.REDIS_URL) return null;
  if (env.NODE_ENV === 'test' && process.env.FORCE_REDIS_IN_TEST !== 'true') {
    return null;
  }
  if (!redisClient) {
    const useTls = env.REDIS_URL.startsWith('rediss://');
    redisClient = new IORedis(env.REDIS_URL, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      lazyConnect: true,
      ...(useTls ? { tls: { rejectUnauthorized: true } } : {}),
    });
    redisClient.on('error', (err) => {
      logger.warn({ err: err.message }, 'Redis connection error');
    });
  }
  return redisClient;
}

export function getOutboxQueue(): Queue | null {
  const client = getRedisClient();
  if (!client) return null;
  if (!outboxQueue) {
    outboxQueue = new Queue(OUTBOX_QUEUE_NAME, {
      connection: client,
      prefix: KEY_PREFIX,
      defaultJobOptions: {
        attempts: 5,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    });
  }
  return outboxQueue;
}

export async function getCache<T>(key: string): Promise<T | null> {
  const client = getRedisClient();
  if (!client) return null;
  try {
    const raw = await client.get(`${KEY_PREFIX}${key}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function setCache(key: string, value: unknown, ttlSeconds = 60): Promise<void> {
  const client = getRedisClient();
  if (!client) return;
  try {
    await client.set(`${KEY_PREFIX}${key}`, JSON.stringify(value), 'EX', ttlSeconds);
  } catch {
    // Non-fatal cache miss
  }
}

export async function delCache(key: string): Promise<void> {
  const client = getRedisClient();
  if (!client) return;
  try {
    await client.del(`${KEY_PREFIX}${key}`);
  } catch {
    // Non-fatal
  }
}

export async function delCacheByPrefix(prefix: string): Promise<void> {
  const client = getRedisClient();
  if (!client) return;
  try {
    let cursor = '0';
    const match = `${KEY_PREFIX}${prefix}*`;
    do {
      const [nextCursor, keys] = await client.scan(cursor, 'MATCH', match, 'COUNT', 100);
      cursor = nextCursor;
      if (keys.length > 0) {
        await client.del(...keys);
      }
    } while (cursor !== '0');
  } catch {
    // Non-fatal
  }
}

export async function pingRedis(): Promise<{ connected: boolean; mode: string }> {
  const client = getRedisClient();
  if (!client) return { connected: false, mode: 'disabled' };
  try {
    const pong = await client.ping();
    return {
      connected: pong === 'PONG',
      mode: env.REDIS_URL.startsWith('rediss://') ? 'upstash-tls' : 'redis',
    };
  } catch {
    return { connected: false, mode: 'error' };
  }
}

export async function closeRedis(): Promise<void> {
  if (outboxQueue) {
    await outboxQueue.close().catch(() => {});
    outboxQueue = null;
  }
  if (redisClient) {
    await redisClient.quit().catch(() => {});
    redisClient = null;
  }
}
