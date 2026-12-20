import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  ReviewApprovalRequestSchema,
  SubmitApprovalRequestSchema,
} from '@iblos/shared';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requirePermission } from '../middleware/auth.middleware.js';
import { getUserMenus } from '../services/menu.service.js';
import {
  MakerCheckerError,
  cancelApprovalRequest,
  reviewApprovalRequest,
  submitApprovalRequest,
} from '../services/maker-checker.service.js';

const IdParamSchema = z.object({
  id: z.string().uuid(),
});

const ApprovalListQuerySchema = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'EXPIRED']).optional(),
});

export async function rbacRoutes(app: FastifyInstance): Promise<void> {
  // List tenants & branches for organization management and scope selection
  app.get(
    '/api/rbac/organizations',
    { preHandler: [requireAuth, requirePermission('rbac_role:read')] },
    async (_request, reply) => {
      const tenants = await prisma.tenant.findMany({
        include: {
          branches: {
            orderBy: [{ branchType: 'asc' }, { code: 'asc' }],
          },
        },
        orderBy: { code: 'asc' },
      });
      return reply.send({ tenants });
    },
  );

  // List all menus with bound permissions for Menu Management
  app.get(
    '/api/rbac/menus',
    { preHandler: [requireAuth, requirePermission('menu:read')] },
    async (_request, reply) => {
      const menus = await prisma.menu.findMany({
        include: {
          menuPermissions: {
            include: { permission: { select: { id: true, code: true } } },
          },
        },
        orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
      });
      return reply.send({
        menus: menus.map((m) => ({
          id: m.id,
          parentId: m.parentId,
          code: m.code,
          title: m.title,
          routePath: m.routePath,
          icon: m.icon,
          sortOrder: m.sortOrder,
          isActive: m.isActive,
          permissionIds: m.menuPermissions.map((mp) => mp.permission.id),
          permissionCodes: m.menuPermissions.map((mp) => mp.permission.code),
        })),
      });
    },
  );

  // List all permissions grouped or flat
  app.get(
    '/api/rbac/permissions',
    { preHandler: [requireAuth, requirePermission('rbac_role:read')] },
    async (_request, reply) => {
      const permissions = await prisma.permission.findMany({
        orderBy: [{ module: 'asc' }, { code: 'asc' }],
      });
      return reply.send({ permissions });
    },
  );

  // List roles with attached permission codes
  app.get(
    '/api/rbac/roles',
    { preHandler: [requireAuth, requirePermission('rbac_role:read')] },
    async (_request, reply) => {
      const roles = await prisma.role.findMany({
        include: {
          rolePermissions: {
            include: { permission: { select: { id: true, code: true } } },
          },
        },
        orderBy: { code: 'asc' },
      });

      return reply.send({
        roles: roles.map((r) => ({
          id: r.id,
          code: r.code,
          name: r.name,
          description: r.description,
          scopeLevel: r.scopeLevel,
          isSystem: r.isSystem,
          permissionIds: r.rolePermissions.map((rp) => rp.permission.id),
          permissionCodes: r.rolePermissions.map((rp) => rp.permission.code),
        })),
      });
    },
  );

  // List users and their scoped role assignments
  app.get(
    '/api/rbac/users',
    { preHandler: [requireAuth, requirePermission('rbac_user_role:read')] },
    async (_request, reply) => {
      const users = await prisma.user.findMany({
        select: {
          id: true,
          email: true,
          fullName: true,
          isActive: true,
          userRoles: {
            include: {
              role: { select: { id: true, code: true, name: true, scopeLevel: true } },
              tenant: { select: { id: true, code: true, name: true } },
              branch: { select: { id: true, code: true, name: true } },
            },
          },
        },
        orderBy: { email: 'asc' },
      });
      return reply.send({ users });
    },
  );

  // Get dynamic menu tree for authenticated user
  app.get('/api/menus/me', { preHandler: [requireAuth] }, async (request, reply) => {
    const ctx = request.authContext!;
    const menus = await getUserMenus(prisma, ctx.permissions);
    return reply.send({ menus });
  });

  // Maker-Checker: List approval requests
  app.get(
    '/api/approvals',
    { preHandler: [requireAuth, requirePermission('rbac_approval:read')] },
    async (request, reply) => {
      const query = ApprovalListQuerySchema.safeParse(request.query);
      if (!query.success) {
        return reply.code(400).send({ error: 'VALIDATION_ERROR', details: query.error.flatten() });
      }

      const ctx = request.authContext!;
      const requests = await prisma.approvalRequest.findMany({
        where: {
          ...(query.data.status ? { status: query.data.status } : {}),
          ...(ctx.tenantId ? { OR: [{ tenantId: ctx.tenantId }, { tenantId: null }] } : {}),
        },
        include: {
          maker: { select: { id: true, fullName: true, email: true } },
          checker: { select: { id: true, fullName: true, email: true } },
          logs: {
            include: { actor: { select: { id: true, fullName: true } } },
            orderBy: { createdAt: 'asc' },
          },
        },
        orderBy: { submittedAt: 'desc' },
      });

      const sanitized = requests.map((req) => {
        const raw = req.proposedPayload;
        if (raw && typeof raw === 'object' && !Array.isArray(raw) && 'passwordHash' in raw) {
          const copy = { ...(raw as Record<string, unknown>) };
          copy.passwordHash = '[REDACTED]';
          return { ...req, proposedPayload: copy };
        }
        return req;
      });

      return reply.send({ requests: sanitized });
    },
  );

  // Maker-Checker: Submit a staged RBAC/Menu mutation (Maker)
  app.post(
    '/api/approvals',
    { preHandler: [requireAuth, requirePermission('rbac_role:manage')] },
    async (request, reply) => {
      const parsed = SubmitApprovalRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      }

      const ctx = request.authContext!;
      try {
        const created = await submitApprovalRequest(prisma, {
          makerId: ctx.userId,
          tenantId: ctx.tenantId,
          branchId: ctx.branchId,
          input: parsed.data,
        });
        return reply.code(201).send({ request: created });
      } catch (err) {
        if (err instanceof MakerCheckerError) {
          return reply.code(err.statusCode).send({ error: err.code, message: err.message });
        }
        throw err;
      }
    },
  );

  // Maker-Checker: Approve a pending request (Checker — four-eyes enforced)
  app.post(
    '/api/approvals/:id/approve',
    { preHandler: [requireAuth, requirePermission('rbac_approval:review')] },
    async (request, reply) => {
      const params = IdParamSchema.safeParse(request.params);
      const body = ReviewApprovalRequestSchema.safeParse(request.body ?? {});
      if (!params.success || !body.success) {
        return reply.code(400).send({ error: 'VALIDATION_ERROR' });
      }

      const ctx = request.authContext!;
      try {
        const updated = await reviewApprovalRequest(prisma, {
          requestId: params.data.id,
          checkerId: ctx.userId,
          decision: 'APPROVED',
          remarks: body.data.remarks,
        });
        return reply.send({ request: updated });
      } catch (err) {
        if (err instanceof MakerCheckerError) {
          return reply.code(err.statusCode).send({ error: err.code, message: err.message });
        }
        throw err;
      }
    },
  );

  // Maker-Checker: Reject a pending request (Checker — four-eyes enforced)
  app.post(
    '/api/approvals/:id/reject',
    { preHandler: [requireAuth, requirePermission('rbac_approval:review')] },
    async (request, reply) => {
      const params = IdParamSchema.safeParse(request.params);
      const body = ReviewApprovalRequestSchema.safeParse(request.body ?? {});
      if (!params.success || !body.success) {
        return reply.code(400).send({ error: 'VALIDATION_ERROR' });
      }

      const ctx = request.authContext!;
      try {
        const updated = await reviewApprovalRequest(prisma, {
          requestId: params.data.id,
          checkerId: ctx.userId,
          decision: 'REJECTED',
          remarks: body.data.remarks,
        });
        return reply.send({ request: updated });
      } catch (err) {
        if (err instanceof MakerCheckerError) {
          return reply.code(err.statusCode).send({ error: err.code, message: err.message });
        }
        throw err;
      }
    },
  );

  // Maker-Checker: Cancel own pending request (Maker)
  app.post(
    '/api/approvals/:id/cancel',
    { preHandler: [requireAuth, requirePermission('rbac_role:manage')] },
    async (request, reply) => {
      const params = IdParamSchema.safeParse(request.params);
      const body = ReviewApprovalRequestSchema.safeParse(request.body ?? {});
      if (!params.success || !body.success) {
        return reply.code(400).send({ error: 'VALIDATION_ERROR' });
      }

      const ctx = request.authContext!;
      try {
        const updated = await cancelApprovalRequest(prisma, {
          requestId: params.data.id,
          makerId: ctx.userId,
          remarks: body.data.remarks,
        });
        return reply.send({ request: updated });
      } catch (err) {
        if (err instanceof MakerCheckerError) {
          return reply.code(err.statusCode).send({ error: err.code, message: err.message });
        }
        throw err;
      }
    },
  );
}
