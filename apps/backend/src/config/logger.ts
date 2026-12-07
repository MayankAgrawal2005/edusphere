import pino from 'pino';
import { env } from './env';

export const logger = pino({
  level: env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      '*.password',
      '*.passwordHash',
      '*.token',
      '*.accessToken',
      '*.refreshToken',
      '*.secret',
      '*.apiKey',
      '*.serviceRoleKey',
    ],
    censor: '[REDACTED]',
  },
  base: {
    service: 'edusphere-backend',
    env: env.NODE_ENV,
  },
});
