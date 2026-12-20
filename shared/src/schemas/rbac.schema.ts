import { z } from 'zod';

export const BranchTypeEnum = z.enum(['HQ', 'REGION', 'BRANCH']);
export type BranchType = z.infer<typeof BranchTypeEnum>;

export const RoleScopeLevelEnum = z.enum(['GLOBAL', 'TENANT', 'BRANCH']);
export type RoleScopeLevel = z.infer<typeof RoleScopeLevelEnum>;

export const ApprovalEntityTypeEnum = z.enum([
  'ROLE',
  'ROLE_PERMISSIONS',
  'USER_ROLE',
  'USER',
  'PERMISSION',
  'MENU',
  'MENU_PERMISSIONS',
  'TENANT',
  'BRANCH',
  'PRODUCT',
]);
export type ApprovalEntityType = z.infer<typeof ApprovalEntityTypeEnum>;

export const ApprovalActionTypeEnum = z.enum([
  'CREATE',
  'UPDATE',
  'DELETE',
  'BULK_SYNC',
]);
export type ApprovalActionType = z.infer<typeof ApprovalActionTypeEnum>;

export const ApprovalStatusEnum = z.enum([
  'PENDING',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
  'EXPIRED',
]);
export type ApprovalStatus = z.infer<typeof ApprovalStatusEnum>;

export const ApprovalLogActionEnum = z.enum([
  'SUBMITTED',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
  'EXPIRED',
]);
export type ApprovalLogAction = z.infer<typeof ApprovalLogActionEnum>;

export const TenantDtoSchema = z.object({
  id: z.string().uuid(),
  code: z.string().min(1).max(64),
  name: z.string().min(1).max(128),
  isActive: z.boolean(),
});
export type TenantDto = z.infer<typeof TenantDtoSchema>;

export const BranchDtoSchema = z.object({
  id: z.string().uuid(),
  tenantId: z.string().uuid(),
  parentBranchId: z.string().uuid().nullable(),
  code: z.string().min(1).max(32),
  name: z.string().min(1).max(128),
  branchType: BranchTypeEnum,
  isActive: z.boolean(),
});
export type BranchDto = z.infer<typeof BranchDtoSchema>;

export const PermissionDtoSchema = z.object({
  id: z.string().uuid(),
  code: z.string().min(1).max(128),
  module: z.string().min(1).max(64),
  action: z.string().min(1).max(32),
  description: z.string().nullable(),
});
export type PermissionDto = z.infer<typeof PermissionDtoSchema>;

export const RoleDtoSchema = z.object({
  id: z.string().uuid(),
  code: z.string().min(1).max(64),
  name: z.string().min(1).max(128),
  description: z.string().nullable(),
  scopeLevel: RoleScopeLevelEnum,
  isSystem: z.boolean(),
  permissionIds: z.array(z.string().uuid()).optional(),
  permissionCodes: z.array(z.string()).optional(),
});
export type RoleDto = z.infer<typeof RoleDtoSchema>;

export const CreateRolePayloadSchema = z.object({
  code: z
    .string()
    .min(2)
    .max(64)
    .regex(/^[A-Z0-9_]+$/, 'Role code must be uppercase alphanumeric with underscores'),
  name: z.string().min(2).max(128),
  description: z.string().max(500).nullable().optional(),
  scopeLevel: RoleScopeLevelEnum.default('BRANCH'),
  permissionIds: z.array(z.string().uuid()).default([]),
});
export type CreateRolePayload = z.infer<typeof CreateRolePayloadSchema>;

export const UpdateRolePayloadSchema = z.object({
  name: z.string().min(2).max(128),
  description: z.string().max(500).nullable().optional(),
  scopeLevel: RoleScopeLevelEnum,
  permissionIds: z.array(z.string().uuid()),
});
export type UpdateRolePayload = z.infer<typeof UpdateRolePayloadSchema>;

// --- User CRUD Payloads ---
export const CreateUserPayloadSchema = z.object({
  email: z.string().email().max(255),
  fullName: z.string().min(2).max(128),
  password: z.string().min(8).max(128).optional(),
  passwordHash: z.string().min(10).optional(),
  isActive: z.boolean().default(true),
});
export type CreateUserPayload = z.infer<typeof CreateUserPayloadSchema>;

export const UpdateUserPayloadSchema = z.object({
  fullName: z.string().min(2).max(128),
  isActive: z.boolean(),
  password: z.string().min(8).max(128).optional(),
  passwordHash: z.string().min(10).optional(),
});
export type UpdateUserPayload = z.infer<typeof UpdateUserPayloadSchema>;

// --- Permission CRUD Payloads ---
export const CreatePermissionPayloadSchema = z.object({
  code: z
    .string()
    .min(3)
    .max(128)
    .regex(/^[a-z0-9_]+:[a-z0-9_]+$/, 'Permission code must follow resource:action format'),
  module: z.string().min(2).max(64),
  action: z.string().min(2).max(32),
  description: z.string().max(500).nullable().optional(),
});
export type CreatePermissionPayload = z.infer<typeof CreatePermissionPayloadSchema>;

export const UpdatePermissionPayloadSchema = z.object({
  module: z.string().min(2).max(64),
  action: z.string().min(2).max(32),
  description: z.string().max(500).nullable().optional(),
});
export type UpdatePermissionPayload = z.infer<typeof UpdatePermissionPayloadSchema>;

// --- Menu CRUD Payloads ---
export const MenuAdminDtoSchema = z.object({
  id: z.string().uuid(),
  parentId: z.string().uuid().nullable(),
  code: z.string().min(1).max(64),
  title: z.string().min(1).max(128),
  routePath: z.string().max(255).nullable(),
  icon: z.string().max(64).nullable(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  permissionIds: z.array(z.string().uuid()),
  permissionCodes: z.array(z.string()),
});
export type MenuAdminDto = z.infer<typeof MenuAdminDtoSchema>;

export const CreateMenuPayloadSchema = z.object({
  code: z
    .string()
    .min(2)
    .max(64)
    .regex(/^[A-Z0-9_]+$/, 'Menu code must be uppercase alphanumeric with underscores'),
  title: z.string().min(2).max(128),
  parentId: z.string().uuid().nullable().default(null),
  routePath: z.string().max(255).nullable().default(null),
  icon: z.string().max(64).nullable().default(null),
  sortOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
  permissionIds: z.array(z.string().uuid()).default([]),
});
export type CreateMenuPayload = z.infer<typeof CreateMenuPayloadSchema>;

export const UpdateMenuPayloadSchema = z.object({
  title: z.string().min(2).max(128),
  parentId: z.string().uuid().nullable().default(null),
  routePath: z.string().max(255).nullable().default(null),
  icon: z.string().max(64).nullable().default(null),
  sortOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
  permissionIds: z.array(z.string().uuid()).default([]),
});
export type UpdateMenuPayload = z.infer<typeof UpdateMenuPayloadSchema>;

// --- Tenant & Branch CRUD Payloads ---
export const CreateTenantPayloadSchema = z.object({
  code: z
    .string()
    .min(2)
    .max(64)
    .regex(/^[A-Z0-9_-]+$/, 'Tenant code must be uppercase alphanumeric with underscores or hyphens'),
  name: z.string().min(2).max(128),
  isActive: z.boolean().default(true),
});
export type CreateTenantPayload = z.infer<typeof CreateTenantPayloadSchema>;

export const UpdateTenantPayloadSchema = z.object({
  name: z.string().min(2).max(128),
  isActive: z.boolean(),
});
export type UpdateTenantPayload = z.infer<typeof UpdateTenantPayloadSchema>;

export const CreateBranchPayloadSchema = z.object({
  tenantId: z.string().uuid(),
  parentBranchId: z.string().uuid().nullable().default(null),
  code: z
    .string()
    .min(2)
    .max(32)
    .regex(/^[A-Z0-9_-]+$/, 'Branch code must be uppercase alphanumeric with underscores or hyphens'),
  name: z.string().min(2).max(128),
  branchType: BranchTypeEnum.default('BRANCH'),
  isActive: z.boolean().default(true),
});
export type CreateBranchPayload = z.infer<typeof CreateBranchPayloadSchema>;

export const UpdateBranchPayloadSchema = z.object({
  parentBranchId: z.string().uuid().nullable().default(null),
  name: z.string().min(2).max(128),
  branchType: BranchTypeEnum,
  isActive: z.boolean(),
});
export type UpdateBranchPayload = z.infer<typeof UpdateBranchPayloadSchema>;

export const UpdateRolePermissionsPayloadSchema = z.object({
  roleId: z.string().uuid(),
  permissionIds: z.array(z.string().uuid()),
});
export type UpdateRolePermissionsPayload = z.infer<typeof UpdateRolePermissionsPayloadSchema>;

export const AssignUserRolePayloadSchema = z
  .object({
    userId: z.string().uuid(),
    roleId: z.string().uuid(),
    tenantId: z.string().uuid().nullable().default(null),
    branchId: z.string().uuid().nullable().default(null),
  })
  .refine(
    (data) =>
      (data.tenantId === null && data.branchId === null) ||
      (data.tenantId !== null && data.branchId === null) ||
      (data.tenantId !== null && data.branchId !== null),
    {
      message: 'branchId cannot be set without tenantId',
      path: ['branchId'],
    },
  );
export type AssignUserRolePayload = z.infer<typeof AssignUserRolePayloadSchema>;

export interface MenuTreeNodeDto {
  id: string;
  parentId: string | null;
  code: string;
  title: string;
  routePath: string | null;
  icon: string | null;
  sortOrder: number;
  children: MenuTreeNodeDto[];
}

export const MenuTreeNodeSchema: z.ZodType<MenuTreeNodeDto> = z.lazy(() =>
  z.object({
    id: z.string().uuid(),
    parentId: z.string().uuid().nullable(),
    code: z.string().min(1).max(64),
    title: z.string().min(1).max(128),
    routePath: z.string().max(255).nullable(),
    icon: z.string().max(64).nullable(),
    sortOrder: z.number().int(),
    children: z.array(MenuTreeNodeSchema),
  }),
);

export const SubmitApprovalRequestSchema = z.object({
  module: z.string().min(1).max(64).default('RBAC'),
  entityType: ApprovalEntityTypeEnum,
  entityId: z.string().uuid().nullable().default(null),
  actionType: ApprovalActionTypeEnum,
  proposedPayload: z.record(z.unknown()),
  makerRemarks: z.string().max(1000).optional(),
  expiresAt: z.string().datetime().optional(),
});
export type SubmitApprovalRequest = z.infer<typeof SubmitApprovalRequestSchema>;

export const ReviewApprovalRequestSchema = z.object({
  remarks: z.string().max(1000).optional(),
});
export type ReviewApprovalRequest = z.infer<typeof ReviewApprovalRequestSchema>;

export const ApprovalLogDtoSchema = z.object({
  id: z.string().uuid(),
  requestId: z.string().uuid(),
  actorId: z.string().uuid(),
  actorName: z.string().optional(),
  action: ApprovalLogActionEnum,
  remarks: z.string().nullable(),
  createdAt: z.string().datetime(),
});
export type ApprovalLogDto = z.infer<typeof ApprovalLogDtoSchema>;

export const ApprovalRequestDtoSchema = z.object({
  id: z.string().uuid(),
  tenantId: z.string().uuid().nullable(),
  branchId: z.string().uuid().nullable(),
  module: z.string(),
  entityType: ApprovalEntityTypeEnum,
  entityId: z.string().uuid().nullable(),
  actionType: ApprovalActionTypeEnum,
  beforeSnapshot: z.record(z.unknown()).nullable(),
  proposedPayload: z.record(z.unknown()),
  status: ApprovalStatusEnum,
  makerId: z.string().uuid(),
  makerName: z.string().optional(),
  makerRemarks: z.string().nullable(),
  submittedAt: z.string().datetime(),
  checkerId: z.string().uuid().nullable(),
  checkerName: z.string().nullable().optional(),
  checkerRemarks: z.string().nullable(),
  reviewedAt: z.string().datetime().nullable(),
  expiresAt: z.string().datetime().nullable(),
  logs: z.array(ApprovalLogDtoSchema).optional(),
});
export type ApprovalRequestDto = z.infer<typeof ApprovalRequestDtoSchema>;
