import type { PrismaClient } from '../generated/prisma/client.js';
import type { UserScopeAssignmentDto } from '@iblos/shared';

export interface ActiveScope {
  tenantId: string | null;
  branchId: string | null;
}

/**
 * Resolves effective permission codes for a user in their active tenant/branch scope.
 * Matches:
 *  - GLOBAL roles (tenantId IS NULL AND branchId IS NULL)
 *  - TENANT roles matching active tenantId (branchId IS NULL)
 *  - BRANCH roles matching active tenantId AND branchId
 */
export async function resolveEffectivePermissions(
  db: PrismaClient,
  userId: string,
  scope: ActiveScope,
): Promise<string[]> {
  const scopeFilters: Array<{ tenantId: string | null; branchId: string | null }> = [
    { tenantId: null, branchId: null },
  ];

  if (scope.tenantId) {
    scopeFilters.push({ tenantId: scope.tenantId, branchId: null });
  }
  if (scope.tenantId && scope.branchId) {
    scopeFilters.push({ tenantId: scope.tenantId, branchId: scope.branchId });
  }

  const userRoles = await db.userRole.findMany({
    where: {
      userId,
      OR: scopeFilters,
    },
    include: {
      role: {
        include: {
          rolePermissions: {
            include: {
              permission: {
                select: { code: true },
              },
            },
          },
        },
      },
    },
  });

  const permSet = new Set<string>();
  for (const assignment of userRoles) {
    for (const rp of assignment.role.rolePermissions) {
      permSet.add(rp.permission.code);
    }
  }

  return Array.from(permSet).sort();
}

export async function getUserRoleAssignments(
  db: PrismaClient,
  userId: string,
): Promise<UserScopeAssignmentDto[]> {
  const assignments = await db.userRole.findMany({
    where: { userId },
    include: {
      role: true,
      tenant: true,
      branch: true,
    },
    orderBy: { assignedAt: 'asc' },
  });

  return assignments.map((a) => ({
    id: a.id,
    roleId: a.roleId,
    roleCode: a.role.code,
    roleName: a.role.name,
    scopeLevel: a.role.scopeLevel as 'GLOBAL' | 'TENANT' | 'BRANCH',
    tenantId: a.tenantId,
    tenantName: a.tenant?.name ?? null,
    branchId: a.branchId,
    branchName: a.branch?.name ?? null,
  }));
}
