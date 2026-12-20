import type { FastifyReply, FastifyRequest } from 'fastify';
import { JwtUserClaimsSchema, type JwtUserClaims } from '@iblos/shared';
import { prisma } from '../lib/prisma.js';
import { resolveEffectivePermissions } from '../services/rbac.service.js';

export interface AuthenticatedContext {
  userId: string;
  email: string;
  fullName: string;
  tenantId: string | null;
  branchId: string | null;
  permissions: string[];
}

declare module 'fastify' {
  interface FastifyRequest {
    authContext?: AuthenticatedContext;
  }
}

/**
 * Zero-Trust JWT Authentication preHandler (.antigravity/rules.md):
 * Extracts userId and active organizational scope exclusively from the verified HS256 JWT.
 * Never trusts client-supplied actor/role fields from request bodies.
 */
export async function requireAuth(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  try {
    const decoded = await request.jwtVerify<JwtUserClaims>();
    const claims = JwtUserClaimsSchema.parse(decoded);

    const user = await prisma.user.findUnique({
      where: { id: claims.sub },
      select: { id: true, isActive: true, email: true, fullName: true },
    });

    if (!user || !user.isActive) {
      reply.code(401).send({ error: 'UNAUTHORIZED', message: 'Account is inactive or not found.' });
      return;
    }

    const permissions = await resolveEffectivePermissions(prisma, user.id, {
      tenantId: claims.tenantId,
      branchId: claims.branchId,
    });

    request.authContext = {
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      tenantId: claims.tenantId,
      branchId: claims.branchId,
      permissions,
    };
  } catch {
    reply.code(401).send({ error: 'UNAUTHORIZED', message: 'Invalid or expired authentication token.' });
  }
}

/**
 * Permission-based authorization preHandler.
 * Enforces granular permissions.code rather than hardcoded role names.
 */
export function requirePermission(permissionCode: string) {
  return async function permissionGuard(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<void> {
    const ctx = request.authContext;
    if (!ctx) {
      reply.code(401).send({ error: 'UNAUTHORIZED', message: 'Authentication required.' });
      return;
    }

    if (!ctx.permissions.includes(permissionCode)) {
      reply.code(403).send({
        error: 'FORBIDDEN',
        message: `Missing required permission: ${permissionCode}`,
      });
    }
  };
}
