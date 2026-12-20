import type { FastifyInstance } from 'fastify';
import bcrypt from 'bcryptjs';
import { LoginRequestSchema, type AuthMeResponse, type JwtUserClaims } from '@iblos/shared';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { getUserRoleAssignments, resolveEffectivePermissions } from '../services/rbac.service.js';
import { getUserMenus } from '../services/menu.service.js';

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/auth/login', async (request, reply) => {
    const parsed = LoginRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'VALIDATION_ERROR',
        details: parsed.error.flatten(),
      });
    }

    const { email, password, tenantId, branchId } = parsed.data;
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (!user || !user.isActive) {
      return reply.code(401).send({
        error: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      });
    }

    const validPassword = await bcrypt.compare(password, user.passwordHash);
    if (!validPassword) {
      return reply.code(401).send({
        error: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      });
    }

    const roles = await getUserRoleAssignments(prisma, user.id);

    // Default to the first assigned scope if caller did not explicitly pick one
    const defaultRole = roles[0];
    const activeTenantId = tenantId !== undefined ? tenantId : (defaultRole?.tenantId ?? null);
    const activeBranchId = branchId !== undefined ? branchId : (defaultRole?.branchId ?? null);

    const claims: JwtUserClaims = {
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
      tenantId: activeTenantId,
      branchId: activeBranchId,
    };

    const accessToken = app.jwt.sign(claims, {
      algorithm: 'HS256',
      expiresIn: process.env.JWT_EXPIRES_IN ?? '8h',
    });

    const permissions = await resolveEffectivePermissions(prisma, user.id, {
      tenantId: activeTenantId,
      branchId: activeBranchId,
    });
    const menus = await getUserMenus(prisma, permissions);

    const profile: AuthMeResponse = {
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        isActive: user.isActive,
      },
      activeScope: {
        tenantId: activeTenantId,
        branchId: activeBranchId,
      },
      roles,
      permissions,
      menus,
    };

    return reply.send({ accessToken, profile });
  });

  app.get('/api/auth/me', { preHandler: [requireAuth] }, async (request, reply) => {
    const ctx = request.authContext!;
    const roles = await getUserRoleAssignments(prisma, ctx.userId);
    const menus = await getUserMenus(prisma, ctx.permissions);

    const profile: AuthMeResponse = {
      user: {
        id: ctx.userId,
        email: ctx.email,
        fullName: ctx.fullName,
        isActive: true,
      },
      activeScope: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
      },
      roles,
      permissions: ctx.permissions,
      menus,
    };

    return reply.send(profile);
  });
}
