import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { RoleName } from '@edusphere/shared';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { getCache, setCache } from '../config/redis';
import { Errors } from '../utils/errors';

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  roles: RoleName[];
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthenticatedUser;
  }
}

interface AccessTokenPayload {
  sub: string;
  email: string;
  roles: RoleName[];
  type: 'access';
}

function extractToken(req: Request): string | null {
  const cookieToken = req.cookies?.edusphere_access;
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = extractToken(req);
    if (!token) {
      next(Errors.sessionExpired());
      return;
    }

    let decoded: AccessTokenPayload;
    try {
      decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
    } catch {
      next(Errors.sessionExpired());
      return;
    }

    if (decoded.type !== 'access' || !decoded.sub) {
      next(Errors.sessionExpired());
      return;
    }

    const cacheKey = `auth:user:${decoded.sub}`;
    let cachedUser = await getCache<{
      id: string;
      email: string;
      fullName: string;
      isActive: boolean;
      roles: RoleName[];
    }>(cacheKey);

    if (!cachedUser) {
      const dbUser = await prisma.user.findUnique({
        where: { id: decoded.sub },
        select: {
          id: true,
          email: true,
          fullName: true,
          isActive: true,
          roles: { include: { role: { select: { code: true } } } },
        },
      });
      if (!dbUser) {
        next(Errors.sessionExpired());
        return;
      }
      cachedUser = {
        id: dbUser.id,
        email: dbUser.email,
        fullName: dbUser.fullName,
        isActive: dbUser.isActive,
        roles: dbUser.roles.map((r) => r.role.code as RoleName),
      };
      await setCache(cacheKey, cachedUser, 30);
    }

    if (!cachedUser.isActive) {
      next(Errors.accountInactive());
      return;
    }

    req.user = {
      id: cachedUser.id,
      email: cachedUser.email,
      fullName: cachedUser.fullName,
      roles: cachedUser.roles,
    };
    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = extractToken(req);
    if (!token) {
      next();
      return;
    }
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
    if (decoded.type === 'access' && decoded.sub) {
      const user = await prisma.user.findUnique({
        where: { id: decoded.sub },
        select: {
          id: true,
          email: true,
          fullName: true,
          isActive: true,
          roles: { include: { role: { select: { code: true } } } },
        },
      });
      if (user && user.isActive) {
        req.user = {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          roles: user.roles.map((r) => r.role.code as RoleName),
        };
      }
    }
  } catch {
    // Ignore invalid optional token
  }
  next();
}

export function requireRoles(...allowedRoles: RoleName[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(Errors.sessionExpired());
      return;
    }
    const hasRole = req.user.roles.some((r) => allowedRoles.includes(r));
    if (!hasRole) {
      next(Errors.accessDenied('You do not have permission to perform this action.'));
      return;
    }
    next();
  };
}
