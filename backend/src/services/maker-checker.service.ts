import bcrypt from 'bcryptjs';
import type { Prisma, PrismaClient } from '../generated/prisma/client.js';
import {
  AssignUserRolePayloadSchema,
  CreateBranchPayloadSchema,
  CreateMenuPayloadSchema,
  CreatePermissionPayloadSchema,
  CreateProductPayloadSchema,
  CreateRolePayloadSchema,
  CreateTenantPayloadSchema,
  CreateUserPayloadSchema,
  UpdateBranchPayloadSchema,
  UpdateMenuPayloadSchema,
  UpdatePermissionPayloadSchema,
  UpdateProductPayloadSchema,
  UpdateRolePayloadSchema,
  UpdateRolePermissionsPayloadSchema,
  UpdateTenantPayloadSchema,
  UpdateUserPayloadSchema,
  type SubmitApprovalRequest,
} from '@iblos/shared';
import { serializeProductVersion } from '../routes/product.routes.js';

export class MakerCheckerError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 400,
    public readonly code: string = 'MAKER_CHECKER_ERROR',
  ) {
    super(message);
    this.name = 'MakerCheckerError';
  }
}

/**
 * Pure four-eyes validation helper (also enforced at DB level via chk_maker_not_checker).
 */
export function assertFourEyesSeparation(makerId: string, checkerId: string): void {
  if (makerId === checkerId) {
    throw new MakerCheckerError(
      'Four-eyes violation: Maker cannot approve or reject their own request.',
      403,
      'FOUR_EYES_VIOLATION',
    );
  }
}

async function prepareStagedPayload(
  entityType: string,
  actionType: string,
  rawPayload: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const payload = { ...rawPayload };

  // Never persist raw passwords in approval_requests.proposed_payload
  if (entityType === 'USER' && (actionType === 'CREATE' || actionType === 'UPDATE')) {
    const rawPassword = typeof payload.password === 'string' ? payload.password : undefined;
    delete payload.password;

    if (actionType === 'CREATE') {
      if (!rawPassword || rawPassword.length < 8) {
        throw new MakerCheckerError(
          'Password of at least 8 characters is required when creating a user.',
          400,
          'INVALID_PASSWORD',
        );
      }
      payload.passwordHash = await bcrypt.hash(rawPassword, 10);
    } else if (rawPassword && rawPassword.length > 0) {
      if (rawPassword.length < 8) {
        throw new MakerCheckerError(
          'New password must be at least 8 characters.',
          400,
          'INVALID_PASSWORD',
        );
      }
      payload.passwordHash = await bcrypt.hash(rawPassword, 10);
    }
  }

  return payload;
}

async function captureBeforeSnapshot(
  tx: Prisma.TransactionClient,
  entityType: string,
  entityId: string | null,
): Promise<Prisma.InputJsonValue | undefined> {
  if (!entityId) return undefined;

  if (entityType === 'ROLE') {
    const existing = await tx.role.findUnique({
      where: { id: entityId },
      include: { rolePermissions: true },
    });
    if (!existing) return undefined;
    return {
      id: existing.id,
      code: existing.code,
      name: existing.name,
      description: existing.description,
      scopeLevel: existing.scopeLevel,
      permissionIds: existing.rolePermissions.map((rp) => rp.permissionId),
    };
  }

  if (entityType === 'ROLE_PERMISSIONS') {
    const existing = await tx.rolePermission.findMany({ where: { roleId: entityId } });
    return {
      roleId: entityId,
      permissionIds: existing.map((rp) => rp.permissionId),
    };
  }

  if (entityType === 'USER') {
    const existing = await tx.user.findUnique({
      where: { id: entityId },
      select: { id: true, email: true, fullName: true, isActive: true },
    });
    if (!existing) return undefined;
    return existing;
  }

  if (entityType === 'PERMISSION') {
    const existing = await tx.permission.findUnique({
      where: { id: entityId },
      select: { id: true, code: true, module: true, action: true, description: true },
    });
    if (!existing) return undefined;
    return existing;
  }

  if (entityType === 'MENU') {
    const existing = await tx.menu.findUnique({
      where: { id: entityId },
      include: { menuPermissions: true },
    });
    if (!existing) return undefined;
    return {
      id: existing.id,
      parentId: existing.parentId,
      code: existing.code,
      title: existing.title,
      routePath: existing.routePath,
      icon: existing.icon,
      sortOrder: existing.sortOrder,
      isActive: existing.isActive,
      permissionIds: existing.menuPermissions.map((mp) => mp.permissionId),
    };
  }

  if (entityType === 'TENANT') {
    const existing = await tx.tenant.findUnique({
      where: { id: entityId },
      select: { id: true, code: true, name: true, isActive: true },
    });
    if (!existing) return undefined;
    return existing;
  }

  if (entityType === 'BRANCH') {
    const existing = await tx.branch.findUnique({
      where: { id: entityId },
      select: {
        id: true,
        tenantId: true,
        parentBranchId: true,
        code: true,
        name: true,
        branchType: true,
        isActive: true,
      },
    });
    if (!existing) return undefined;
    return existing;
  }

  if (entityType === 'PRODUCT') {
    const existing = await tx.product.findUnique({
      where: { id: entityId },
      include: {
        versions: {
          include: { plafondTiers: true },
          orderBy: { versionNumber: 'desc' },
          take: 1,
        },
      },
    });
    if (!existing) return undefined;
    const latest = existing.versions[0];
    return {
      id: existing.id,
      code: existing.code,
      name: existing.name,
      destinationCountry: existing.destinationCountry,
      isActive: existing.isActive,
      version: latest ? serializeProductVersion(latest) : null,
    };
  }

  return undefined;
}

export async function submitApprovalRequest(
  db: PrismaClient,
  params: {
    makerId: string;
    tenantId: string | null;
    branchId: string | null;
    input: SubmitApprovalRequest;
  },
) {
  const { makerId, tenantId, branchId, input } = params;
  const stagedPayload = await prepareStagedPayload(
    input.entityType,
    input.actionType,
    input.proposedPayload,
  );

  return db.$transaction(async (tx) => {
    if (input.entityId) {
      const existingPending = await tx.approvalRequest.findFirst({
        where: {
          entityType: input.entityType,
          entityId: input.entityId,
          status: 'PENDING',
        },
      });
      if (existingPending) {
        throw new MakerCheckerError(
          'A pending approval request already exists for this entity.',
          409,
          'DUPLICATE_PENDING_REQUEST',
        );
      }
    }

    const beforeSnapshot = await captureBeforeSnapshot(
      tx,
      input.entityType,
      input.entityId ?? null,
    );

    const request = await tx.approvalRequest.create({
      data: {
        tenantId,
        branchId,
        module: input.module,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        actionType: input.actionType,
        beforeSnapshot,
        proposedPayload: stagedPayload as Prisma.InputJsonValue,
        status: 'PENDING',
        makerId,
        makerRemarks: input.makerRemarks ?? null,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
      },
    });

    await tx.approvalLog.create({
      data: {
        requestId: request.id,
        actorId: makerId,
        action: 'SUBMITTED',
        remarks: input.makerRemarks ?? null,
      },
    });

    return request;
  });
}

async function applyApprovedMutation(
  tx: Prisma.TransactionClient,
  entityType: string,
  actionType: string,
  entityId: string | null,
  proposedPayload: Prisma.JsonValue,
  checkerId: string,
  tenantId: string | null,
): Promise<void> {
  // --- ROLE ---
  if (entityType === 'ROLE' && actionType === 'CREATE') {
    const parsed = CreateRolePayloadSchema.parse(proposedPayload);
    const createdRole = await tx.role.create({
      data: {
        code: parsed.code,
        name: parsed.name,
        description: parsed.description ?? null,
        scopeLevel: parsed.scopeLevel,
        isSystem: false,
      },
    });
    if (parsed.permissionIds.length > 0) {
      await tx.rolePermission.createMany({
        data: parsed.permissionIds.map((permissionId) => ({
          roleId: createdRole.id,
          permissionId,
        })),
        skipDuplicates: true,
      });
    }
    return;
  }

  if (entityType === 'ROLE' && actionType === 'UPDATE' && entityId) {
    const parsed = UpdateRolePayloadSchema.parse(proposedPayload);
    const existing = await tx.role.findUnique({ where: { id: entityId } });
    if (!existing) {
      throw new MakerCheckerError('Target role no longer exists.', 404, 'ROLE_NOT_FOUND');
    }

    await tx.role.update({
      where: { id: entityId },
      data: {
        name: parsed.name,
        description: parsed.description ?? null,
        scopeLevel: parsed.scopeLevel,
      },
    });

    await tx.rolePermission.deleteMany({ where: { roleId: entityId } });
    if (parsed.permissionIds.length > 0) {
      await tx.rolePermission.createMany({
        data: parsed.permissionIds.map((permissionId) => ({
          roleId: entityId,
          permissionId,
        })),
        skipDuplicates: true,
      });
    }
    return;
  }

  if (entityType === 'ROLE_PERMISSIONS' && (actionType === 'UPDATE' || actionType === 'BULK_SYNC')) {
    const parsed = UpdateRolePermissionsPayloadSchema.parse(proposedPayload);
    const targetRoleId = entityId ?? parsed.roleId;
    await tx.rolePermission.deleteMany({ where: { roleId: targetRoleId } });
    if (parsed.permissionIds.length > 0) {
      await tx.rolePermission.createMany({
        data: parsed.permissionIds.map((permissionId) => ({
          roleId: targetRoleId,
          permissionId,
        })),
        skipDuplicates: true,
      });
    }
    return;
  }

  // --- USER & USER_ROLE ---
  if (entityType === 'USER' && actionType === 'CREATE') {
    const parsed = CreateUserPayloadSchema.parse(proposedPayload);
    if (!parsed.passwordHash) {
      throw new MakerCheckerError('Missing hashed password in staged payload.', 400, 'INVALID_PAYLOAD');
    }
    await tx.user.create({
      data: {
        email: parsed.email.toLowerCase(),
        fullName: parsed.fullName,
        passwordHash: parsed.passwordHash,
        isActive: parsed.isActive,
      },
    });
    return;
  }

  if (entityType === 'USER' && actionType === 'UPDATE' && entityId) {
    const parsed = UpdateUserPayloadSchema.parse(proposedPayload);
    const existing = await tx.user.findUnique({ where: { id: entityId } });
    if (!existing) {
      throw new MakerCheckerError('Target user no longer exists.', 404, 'USER_NOT_FOUND');
    }
    await tx.user.update({
      where: { id: entityId },
      data: {
        fullName: parsed.fullName,
        isActive: parsed.isActive,
        ...(parsed.passwordHash ? { passwordHash: parsed.passwordHash } : {}),
      },
    });
    return;
  }

  if (entityType === 'USER_ROLE' && actionType === 'CREATE') {
    const parsed = AssignUserRolePayloadSchema.parse(proposedPayload);
    await tx.userRole.create({
      data: {
        userId: parsed.userId,
        roleId: parsed.roleId,
        tenantId: parsed.tenantId,
        branchId: parsed.branchId,
      },
    });
    return;
  }

  if (entityType === 'USER_ROLE' && actionType === 'DELETE' && entityId) {
    await tx.userRole.delete({ where: { id: entityId } });
    return;
  }

  // --- PERMISSION ---
  if (entityType === 'PERMISSION' && actionType === 'CREATE') {
    const parsed = CreatePermissionPayloadSchema.parse(proposedPayload);
    await tx.permission.create({
      data: {
        code: parsed.code,
        module: parsed.module,
        action: parsed.action,
        description: parsed.description ?? null,
      },
    });
    return;
  }

  if (entityType === 'PERMISSION' && actionType === 'UPDATE' && entityId) {
    const parsed = UpdatePermissionPayloadSchema.parse(proposedPayload);
    const existing = await tx.permission.findUnique({ where: { id: entityId } });
    if (!existing) {
      throw new MakerCheckerError('Target permission no longer exists.', 404, 'PERMISSION_NOT_FOUND');
    }
    await tx.permission.update({
      where: { id: entityId },
      data: {
        module: parsed.module,
        action: parsed.action,
        description: parsed.description ?? null,
      },
    });
    return;
  }

  // --- MENU ---
  if (entityType === 'MENU' && actionType === 'CREATE') {
    const parsed = CreateMenuPayloadSchema.parse(proposedPayload);
    const createdMenu = await tx.menu.create({
      data: {
        code: parsed.code,
        title: parsed.title,
        parentId: parsed.parentId,
        routePath: parsed.routePath,
        icon: parsed.icon,
        sortOrder: parsed.sortOrder,
        isActive: parsed.isActive,
      },
    });
    if (parsed.permissionIds.length > 0) {
      await tx.menuPermission.createMany({
        data: parsed.permissionIds.map((permissionId) => ({
          menuId: createdMenu.id,
          permissionId,
        })),
        skipDuplicates: true,
      });
    }
    return;
  }

  if (entityType === 'MENU' && actionType === 'UPDATE' && entityId) {
    const parsed = UpdateMenuPayloadSchema.parse(proposedPayload);
    const existing = await tx.menu.findUnique({ where: { id: entityId } });
    if (!existing) {
      throw new MakerCheckerError('Target menu no longer exists.', 404, 'MENU_NOT_FOUND');
    }
    await tx.menu.update({
      where: { id: entityId },
      data: {
        title: parsed.title,
        parentId: parsed.parentId,
        routePath: parsed.routePath,
        icon: parsed.icon,
        sortOrder: parsed.sortOrder,
        isActive: parsed.isActive,
      },
    });
    await tx.menuPermission.deleteMany({ where: { menuId: entityId } });
    if (parsed.permissionIds.length > 0) {
      await tx.menuPermission.createMany({
        data: parsed.permissionIds.map((permissionId) => ({
          menuId: entityId,
          permissionId,
        })),
        skipDuplicates: true,
      });
    }
    return;
  }

  // --- TENANT ---
  if (entityType === 'TENANT' && actionType === 'CREATE') {
    const parsed = CreateTenantPayloadSchema.parse(proposedPayload);
    await tx.tenant.create({
      data: {
        code: parsed.code,
        name: parsed.name,
        isActive: parsed.isActive,
      },
    });
    return;
  }

  if (entityType === 'TENANT' && actionType === 'UPDATE' && entityId) {
    const parsed = UpdateTenantPayloadSchema.parse(proposedPayload);
    const existing = await tx.tenant.findUnique({ where: { id: entityId } });
    if (!existing) {
      throw new MakerCheckerError('Target tenant no longer exists.', 404, 'TENANT_NOT_FOUND');
    }
    await tx.tenant.update({
      where: { id: entityId },
      data: {
        name: parsed.name,
        isActive: parsed.isActive,
      },
    });
    return;
  }

  // --- BRANCH ---
  if (entityType === 'BRANCH' && actionType === 'CREATE') {
    const parsed = CreateBranchPayloadSchema.parse(proposedPayload);
    await tx.branch.create({
      data: {
        tenantId: parsed.tenantId,
        parentBranchId: parsed.parentBranchId,
        code: parsed.code,
        name: parsed.name,
        branchType: parsed.branchType,
        isActive: parsed.isActive,
      },
    });
    return;
  }

  if (entityType === 'BRANCH' && actionType === 'UPDATE' && entityId) {
    const parsed = UpdateBranchPayloadSchema.parse(proposedPayload);
    const existing = await tx.branch.findUnique({ where: { id: entityId } });
    if (!existing) {
      throw new MakerCheckerError('Target branch no longer exists.', 404, 'BRANCH_NOT_FOUND');
    }
    await tx.branch.update({
      where: { id: entityId },
      data: {
        parentBranchId: parsed.parentBranchId,
        name: parsed.name,
        branchType: parsed.branchType,
        isActive: parsed.isActive,
      },
    });
    return;
  }

  // --- PRODUCT (Versioned Effective-Dated Config) ---
  if (entityType === 'PRODUCT' && actionType === 'CREATE') {
    const parsed = CreateProductPayloadSchema.parse(proposedPayload);
    const v = parsed.version;
    const now = new Date();
    const createdProduct = await tx.product.create({
      data: {
        tenantId,
        code: parsed.code,
        name: parsed.name,
        destinationCountry: parsed.destinationCountry,
        isActive: parsed.isActive,
      },
    });
    await tx.productVersion.create({
      data: {
        productId: createdProduct.id,
        versionNumber: 1,
        status: v.status,
        effectiveFrom: new Date(v.effectiveFrom),
        plafondMode: v.plafondMode,
        minPlafond: v.minPlafond,
        maxPlafond: v.maxPlafond,
        referencePlafond: v.referencePlafond ?? null,
        totalTenorMonths: v.totalTenorMonths,
        gracePeriodMonths: v.gracePeriodMonths,
        principalInstalments: v.principalInstalments,
        interestMethod: v.interestMethod,
        interestRateMonthly: v.interestRateMonthly,
        interestRateAnnual: v.interestRateAnnual,
        adminFeePct: v.adminFeePct,
        provisiAmount: v.provisiAmount,
        insurancePricingMode: v.insurancePricingMode,
        insuranceFlatAmount: v.insuranceFlatAmount,
        instalmentCurrency: v.instalmentCurrency,
        settlementCurrency: v.settlementCurrency,
        requiresFxConvert: v.requiresFxConvert,
        guaranteeType: v.guaranteeType,
        guaranteeCoveragePct: v.guaranteeCoveragePct,
        avalisTriggerDpd: v.avalisTriggerDpd ?? null,
        partnerCollectionFeeIdr: v.partnerCollectionFeeIdr,
        partnerCollectionPayee: v.partnerCollectionPayee ?? null,
        latePenaltyDailyPct: v.latePenaltyDailyPct ?? null,
        latePenaltyMonthlyPct: v.latePenaltyMonthlyPct ?? null,
        latePenaltyPolicyRef: v.latePenaltyPolicyRef ?? null,
        approvedById: checkerId,
        approvedAt: now,
        complianceRemarks: v.complianceRemarks ?? null,
        plafondTiers:
          v.plafondTiers.length > 0
            ? {
                create: v.plafondTiers.map((tier) => ({
                  plafondAmount: tier.plafondAmount,
                  cashbackAmount: tier.cashbackAmount,
                })),
              }
            : undefined,
      },
    });
    return;
  }

  if (entityType === 'PRODUCT' && actionType === 'UPDATE' && entityId) {
    const parsed = UpdateProductPayloadSchema.parse(proposedPayload);
    const existing = await tx.product.findUnique({
      where: { id: entityId },
      include: {
        versions: {
          orderBy: { versionNumber: 'desc' },
          take: 1,
        },
      },
    });
    if (!existing) {
      throw new MakerCheckerError('Target product no longer exists.', 404, 'PRODUCT_NOT_FOUND');
    }

    const v = parsed.version;
    const effectiveFrom = new Date(v.effectiveFrom);
    const nextVersionNumber = (existing.versions[0]?.versionNumber ?? 0) + 1;
    const now = new Date();

    await tx.product.update({
      where: { id: entityId },
      data: {
        name: parsed.name,
        destinationCountry: parsed.destinationCountry,
        isActive: parsed.isActive,
      },
    });

    if (v.status === 'ACTIVE') {
      await tx.productVersion.updateMany({
        where: { productId: entityId, status: 'ACTIVE' },
        data: { status: 'SUPERSEDED', effectiveTo: effectiveFrom },
      });
    }

    await tx.productVersion.create({
      data: {
        productId: entityId,
        versionNumber: nextVersionNumber,
        status: v.status,
        effectiveFrom,
        plafondMode: v.plafondMode,
        minPlafond: v.minPlafond,
        maxPlafond: v.maxPlafond,
        referencePlafond: v.referencePlafond ?? null,
        totalTenorMonths: v.totalTenorMonths,
        gracePeriodMonths: v.gracePeriodMonths,
        principalInstalments: v.principalInstalments,
        interestMethod: v.interestMethod,
        interestRateMonthly: v.interestRateMonthly,
        interestRateAnnual: v.interestRateAnnual,
        adminFeePct: v.adminFeePct,
        provisiAmount: v.provisiAmount,
        insurancePricingMode: v.insurancePricingMode,
        insuranceFlatAmount: v.insuranceFlatAmount,
        instalmentCurrency: v.instalmentCurrency,
        settlementCurrency: v.settlementCurrency,
        requiresFxConvert: v.requiresFxConvert,
        guaranteeType: v.guaranteeType,
        guaranteeCoveragePct: v.guaranteeCoveragePct,
        avalisTriggerDpd: v.avalisTriggerDpd ?? null,
        partnerCollectionFeeIdr: v.partnerCollectionFeeIdr,
        partnerCollectionPayee: v.partnerCollectionPayee ?? null,
        latePenaltyDailyPct: v.latePenaltyDailyPct ?? null,
        latePenaltyMonthlyPct: v.latePenaltyMonthlyPct ?? null,
        latePenaltyPolicyRef: v.latePenaltyPolicyRef ?? null,
        approvedById: checkerId,
        approvedAt: now,
        complianceRemarks: v.complianceRemarks ?? null,
        plafondTiers:
          v.plafondTiers.length > 0
            ? {
                create: v.plafondTiers.map((tier) => ({
                  plafondAmount: tier.plafondAmount,
                  cashbackAmount: tier.cashbackAmount,
                })),
              }
            : undefined,
      },
    });
    return;
  }

  throw new MakerCheckerError(
    `Unsupported approval mutation: ${entityType} / ${actionType}`,
    400,
    'UNSUPPORTED_MUTATION',
  );
}

export async function reviewApprovalRequest(
  db: PrismaClient,
  params: {
    requestId: string;
    checkerId: string;
    decision: 'APPROVED' | 'REJECTED';
    remarks?: string;
  },
) {
  const { requestId, checkerId, decision, remarks } = params;

  return db.$transaction(async (tx) => {
    const request = await tx.approvalRequest.findUnique({
      where: { id: requestId },
    });

    if (!request) {
      throw new MakerCheckerError('Approval request not found.', 404, 'NOT_FOUND');
    }

    if (request.status !== 'PENDING') {
      throw new MakerCheckerError(
        `Approval request is already ${request.status}.`,
        409,
        'INVALID_STATUS',
      );
    }

    if (request.expiresAt && request.expiresAt < new Date()) {
      await tx.approvalRequest.update({
        where: { id: request.id },
        data: { status: 'EXPIRED' },
      });
      await tx.approvalLog.create({
        data: {
          requestId: request.id,
          actorId: checkerId,
          action: 'EXPIRED',
          remarks: 'Request expired prior to review.',
        },
      });
      throw new MakerCheckerError('Approval request has expired.', 410, 'REQUEST_EXPIRED');
    }

    assertFourEyesSeparation(request.makerId, checkerId);

    if (decision === 'APPROVED') {
      await applyApprovedMutation(
        tx,
        request.entityType,
        request.actionType,
        request.entityId,
        request.proposedPayload,
        checkerId,
        request.tenantId,
      );
    }

    const updated = await tx.approvalRequest.update({
      where: { id: request.id },
      data: {
        status: decision,
        checkerId,
        checkerRemarks: remarks ?? null,
        reviewedAt: new Date(),
      },
    });

    await tx.approvalLog.create({
      data: {
        requestId: request.id,
        actorId: checkerId,
        action: decision,
        remarks: remarks ?? null,
      },
    });

    return updated;
  });
}

export async function cancelApprovalRequest(
  db: PrismaClient,
  params: {
    requestId: string;
    makerId: string;
    remarks?: string;
  },
) {
  const { requestId, makerId, remarks } = params;

  return db.$transaction(async (tx) => {
    const request = await tx.approvalRequest.findUnique({
      where: { id: requestId },
    });

    if (!request) {
      throw new MakerCheckerError('Approval request not found.', 404, 'NOT_FOUND');
    }

    if (request.status !== 'PENDING') {
      throw new MakerCheckerError(
        `Cannot cancel request in status ${request.status}.`,
        409,
        'INVALID_STATUS',
      );
    }

    if (request.makerId !== makerId) {
      throw new MakerCheckerError(
        'Only the original maker can cancel a pending request.',
        403,
        'FORBIDDEN',
      );
    }

    const updated = await tx.approvalRequest.update({
      where: { id: request.id },
      data: { status: 'CANCELLED' },
    });

    await tx.approvalLog.create({
      data: {
        requestId: request.id,
        actorId: makerId,
        action: 'CANCELLED',
        remarks: remarks ?? null,
      },
    });

    return updated;
  });
}
