import { describe, expect, it } from 'vitest';
import {
  CreateBranchPayloadSchema,
  CreateMenuPayloadSchema,
  CreatePermissionPayloadSchema,
  CreateTenantPayloadSchema,
  CreateUserPayloadSchema,
  UpdateRolePayloadSchema,
} from '@iblos/shared';
import { buildFilteredMenuTree, type FlatMenuRecord } from '../src/services/menu.service.js';
import {
  MakerCheckerError,
  assertFourEyesSeparation,
} from '../src/services/maker-checker.service.js';

describe('Dynamic Menu Tree Visibility Rules (docs/rbac.md)', () => {
  const sampleMenus: FlatMenuRecord[] = [
    {
      id: '10000000-0000-0000-0000-000000000001',
      parentId: null,
      code: 'RBAC_ADMIN',
      title: 'Access & Security',
      routePath: null,
      icon: 'shield',
      sortOrder: 10,
      requiredPermissionCodes: [],
    },
    {
      id: '10000000-0000-0000-0000-000000000002',
      parentId: '10000000-0000-0000-0000-000000000001',
      code: 'RBAC_ROLES',
      title: 'Roles & Assignments',
      routePath: '/backoffice/rbac',
      icon: 'users',
      sortOrder: 11,
      requiredPermissionCodes: ['rbac_role:read'],
    },
    {
      id: '10000000-0000-0000-0000-000000000003',
      parentId: '10000000-0000-0000-0000-000000000001',
      code: 'RBAC_APPROVALS',
      title: 'Maker-Checker Inbox',
      routePath: '/backoffice/approvals',
      icon: 'check-circle',
      sortOrder: 12,
      requiredPermissionCodes: ['rbac_approval:read'],
    },
    {
      id: '20000000-0000-0000-0000-000000000001',
      parentId: null,
      code: 'LOS_PDL',
      title: 'Pre-Departure Loan',
      routePath: null,
      icon: 'briefcase',
      sortOrder: 20,
      requiredPermissionCodes: [],
    },
    {
      id: '20000000-0000-0000-0000-000000000002',
      parentId: '20000000-0000-0000-0000-000000000001',
      code: 'LOS_BATCH_INTAKE',
      title: 'Batch Applications',
      routePath: '/applicant',
      icon: 'file',
      sortOrder: 21,
      requiredPermissionCodes: ['batch_application:read'],
    },
  ];

  it('hides parent folders that have zero accessible children', () => {
    const tree = buildFilteredMenuTree(sampleMenus, new Set(['rbac_approval:read']));

    expect(tree).toHaveLength(1);
    expect(tree[0]?.code).toBe('RBAC_ADMIN');
    expect(tree[0]?.children).toHaveLength(1);
    expect(tree[0]?.children[0]?.code).toBe('RBAC_APPROVALS');
  });

  it('returns empty tree when user holds no matching permissions', () => {
    const tree = buildFilteredMenuTree(sampleMenus, new Set());
    expect(tree).toEqual([]);
  });

  it('shows all folders when user holds permissions across modules', () => {
    const tree = buildFilteredMenuTree(
      sampleMenus,
      new Set(['rbac_role:read', 'batch_application:read']),
    );
    expect(tree.map((n) => n.code)).toEqual(['RBAC_ADMIN', 'LOS_PDL']);
  });
});

describe('Maker-Checker Four-Eyes Enforcement', () => {
  it('blocks Maker from approving or rejecting their own request', () => {
    const userId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    expect(() => assertFourEyesSeparation(userId, userId)).toThrowError(MakerCheckerError);
  });

  it('allows a distinct Checker to review a Maker request', () => {
    const makerId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    const checkerId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
    expect(() => assertFourEyesSeparation(makerId, checkerId)).not.toThrow();
  });

  it('validates UpdateRolePayloadSchema for staged role edits', () => {
    const valid = UpdateRolePayloadSchema.safeParse({
      name: 'Senior Credit Analyst',
      description: 'Updated branch analyst role',
      scopeLevel: 'BRANCH',
      permissionIds: ['11111111-1111-1111-1111-111111111111'],
    });
    expect(valid.success).toBe(true);

    const invalid = UpdateRolePayloadSchema.safeParse({
      name: 'A',
      scopeLevel: 'INVALID_SCOPE',
      permissionIds: ['not-a-uuid'],
    });
    expect(invalid.success).toBe(false);
  });

  it('validates CRUD schemas for User, Permission, Menu, Tenant, and Branch', () => {
    expect(
      CreateUserPayloadSchema.safeParse({
        email: 'staff@iblos.co.id',
        fullName: 'Rina Kusuma',
        password: 'Password123!',
      }).success,
    ).toBe(true);

    expect(
      CreatePermissionPayloadSchema.safeParse({
        code: 'collection:escalate',
        module: 'Collection',
        action: 'escalate',
      }).success,
    ).toBe(true);

    expect(
      CreateMenuPayloadSchema.safeParse({
        code: 'LOS_COLLECTION',
        title: 'Collection & Aging',
        routePath: '/backoffice/collection',
        sortOrder: 30,
      }).success,
    ).toBe(true);

    expect(
      CreateTenantPayloadSchema.safeParse({
        code: 'IBLOS_MY',
        name: 'IBLOS Malaysia',
      }).success,
    ).toBe(true);

    expect(
      CreateBranchPayloadSchema.safeParse({
        tenantId: '11111111-1111-1111-1111-111111111111',
        code: 'BR-SMG-01',
        name: 'Cabang Semarang',
        branchType: 'BRANCH',
      }).success,
    ).toBe(true);
  });
});
