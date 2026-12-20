import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL ?? '' });
const prisma = new PrismaClient({ adapter });

const PERMISSIONS_SEED = [
  // RBAC & Security Administration
  { code: 'rbac_role:read', module: 'RBAC', action: 'read', description: 'View roles and permission matrix' },
  { code: 'rbac_role:manage', module: 'RBAC', action: 'manage', description: 'Submit role/permission changes (Maker)' },
  { code: 'rbac_user_role:read', module: 'RBAC', action: 'read', description: 'View scoped user-role assignments' },
  { code: 'rbac_user_role:manage', module: 'RBAC', action: 'manage', description: 'Submit user-role assignment changes (Maker)' },
  { code: 'rbac_approval:read', module: 'RBAC', action: 'read', description: 'View Maker-Checker approval inbox' },
  { code: 'rbac_approval:review', module: 'RBAC', action: 'approve', description: 'Approve or reject staged RBAC changes (Checker)' },
  { code: 'menu:read', module: 'Navigation', action: 'read', description: 'View menu configuration' },
  { code: 'menu:manage', module: 'Navigation', action: 'manage', description: 'Submit menu configuration changes (Maker)' },

  // LOS PDL Core Permissions (ready for upcoming modules)
  { code: 'product:read', module: 'Product', action: 'read', description: 'View PDL product catalog and versioned parameter matrix' },
  { code: 'product:manage', module: 'Product', action: 'manage', description: 'Propose new PDL products and version updates (Maker)' },
  { code: 'batch_application:read', module: 'Loan Origination', action: 'read', description: 'View batch CPMI applications' },
  { code: 'batch_application:create', module: 'Loan Origination', action: 'create', description: 'Upload or create batch applications' },
  { code: 'verification_rac:read', module: 'Verification & RAC', action: 'read', description: 'View SLIK, KTP, and RAC outcomes' },
  { code: 'verification_rac:execute', module: 'Verification & RAC', action: 'execute', description: 'Trigger SLIK/KTP verification and RAC evaluation' },
  { code: 'disbursement:read', module: 'Disbursement', action: 'read', description: 'View disbursement requests and akad schedules' },
  { code: 'disbursement:approve', module: 'Disbursement', action: 'approve', description: 'Approve disbursement instruction to CBS' },
  { code: 'collection:read', module: 'Collection', action: 'read', description: 'View repayment aging and VA collection status' },
] as const;

async function main(): Promise<void> {
  // 1. Seed Tenant & Branch Hierarchy (HQ -> Region -> Branch)
  const tenant = await prisma.tenant.upsert({
    where: { code: 'IBLOS_ID' },
    update: { name: 'IBLOS Pre-Departure Lending Indonesia', isActive: true },
    create: {
      code: 'IBLOS_ID',
      name: 'IBLOS Pre-Departure Lending Indonesia',
      isActive: true,
    },
  });

  const hqBranch = await prisma.branch.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: 'HQ-JKT' } },
    update: { name: 'Head Office Jakarta', branchType: 'HQ', isActive: true },
    create: {
      tenantId: tenant.id,
      code: 'HQ-JKT',
      name: 'Head Office Jakarta',
      branchType: 'HQ',
      isActive: true,
    },
  });

  const regionJava = await prisma.branch.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: 'REG-JAVA' } },
    update: { name: 'Regional Java', branchType: 'REGION', parentBranchId: hqBranch.id, isActive: true },
    create: {
      tenantId: tenant.id,
      parentBranchId: hqBranch.id,
      code: 'REG-JAVA',
      name: 'Regional Java',
      branchType: 'REGION',
      isActive: true,
    },
  });

  const branchSby = await prisma.branch.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: 'BR-SBY-01' } },
    update: { name: 'Cabang Surabaya', branchType: 'BRANCH', parentBranchId: regionJava.id, isActive: true },
    create: {
      tenantId: tenant.id,
      parentBranchId: regionJava.id,
      code: 'BR-SBY-01',
      name: 'Cabang Surabaya',
      branchType: 'BRANCH',
      isActive: true,
    },
  });

  // 2. Seed Permissions
  const permissionMap = new Map<string, string>();
  for (const perm of PERMISSIONS_SEED) {
    const record = await prisma.permission.upsert({
      where: { code: perm.code },
      update: { module: perm.module, action: perm.action, description: perm.description },
      create: perm,
    });
    permissionMap.set(record.code, record.id);
  }

  // 3. Seed System Roles
  const roleDefinitions = [
    {
      code: 'SUPERADMIN',
      name: 'System Super Administrator',
      description: 'Global unrestricted access across all tenants and branches',
      scopeLevel: 'GLOBAL',
      isSystem: true,
      permissions: PERMISSIONS_SEED.map((p) => p.code),
    },
    {
      code: 'RBAC_MAKER',
      name: 'RBAC Security Maker',
      description: 'Proposes changes to roles, permissions, user assignments, and menus',
      scopeLevel: 'TENANT',
      isSystem: true,
      permissions: [
        'rbac_role:read',
        'rbac_role:manage',
        'rbac_user_role:read',
        'rbac_user_role:manage',
        'rbac_approval:read',
        'menu:read',
        'menu:manage',
        'product:read',
        'product:manage',
      ],
    },
    {
      code: 'RBAC_CHECKER',
      name: 'RBAC Security Checker',
      description: 'Reviews and approves/rejects staged RBAC & menu changes (four-eyes)',
      scopeLevel: 'TENANT',
      isSystem: true,
      permissions: [
        'rbac_role:read',
        'rbac_user_role:read',
        'rbac_approval:read',
        'rbac_approval:review',
        'menu:read',
        'product:read',
      ],
    },
    {
      code: 'CREDIT_ANALYST',
      name: 'Credit Analyst',
      description: 'Handles batch intake, SLIK/KTP verification, and RAC review',
      scopeLevel: 'BRANCH',
      isSystem: true,
      permissions: [
        'product:read',
        'batch_application:read',
        'batch_application:create',
        'verification_rac:read',
        'verification_rac:execute',
        'disbursement:read',
      ],
    },
    {
      code: 'BRANCH_MANAGER',
      name: 'Branch Manager',
      description: 'Approves branch disbursement requests and monitors collection',
      scopeLevel: 'BRANCH',
      isSystem: true,
      permissions: [
        'product:read',
        'batch_application:read',
        'verification_rac:read',
        'disbursement:read',
        'disbursement:approve',
        'collection:read',
      ],
    },
  ] as const;

  const roleMap = new Map<string, string>();
  for (const roleDef of roleDefinitions) {
    const role = await prisma.role.upsert({
      where: { code: roleDef.code },
      update: {
        name: roleDef.name,
        description: roleDef.description,
        scopeLevel: roleDef.scopeLevel,
        isSystem: roleDef.isSystem,
      },
      create: {
        code: roleDef.code,
        name: roleDef.name,
        description: roleDef.description,
        scopeLevel: roleDef.scopeLevel,
        isSystem: roleDef.isSystem,
      },
    });
    roleMap.set(role.code, role.id);

    for (const permCode of roleDef.permissions) {
      const permissionId = permissionMap.get(permCode);
      if (permissionId) {
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId } },
          update: {},
          create: { roleId: role.id, permissionId },
        });
      }
    }
  }

  // 4. Seed Dynamic Sidebar Menu Tree
  const menuRbacFolder = await prisma.menu.upsert({
    where: { code: 'RBAC_ADMIN' },
    update: { title: 'Access & Security', icon: 'shield', sortOrder: 10, routePath: null },
    create: {
      code: 'RBAC_ADMIN',
      title: 'Access & Security',
      icon: 'shield',
      sortOrder: 10,
      routePath: null,
    },
  });

  const menuRoles = await prisma.menu.upsert({
    where: { code: 'RBAC_ROLES' },
    update: {
      parentId: menuRbacFolder.id,
      title: 'Roles & Assignments',
      routePath: '/backoffice/rbac',
      icon: 'users',
      sortOrder: 11,
    },
    create: {
      parentId: menuRbacFolder.id,
      code: 'RBAC_ROLES',
      title: 'Roles & Assignments',
      routePath: '/backoffice/rbac',
      icon: 'users',
      sortOrder: 11,
    },
  });

  const menuUsers = await prisma.menu.upsert({
    where: { code: 'RBAC_USERS' },
    update: {
      parentId: menuRbacFolder.id,
      title: 'Users',
      routePath: '/backoffice/users',
      icon: 'user',
      sortOrder: 12,
    },
    create: {
      parentId: menuRbacFolder.id,
      code: 'RBAC_USERS',
      title: 'Users',
      routePath: '/backoffice/users',
      icon: 'user',
      sortOrder: 12,
    },
  });

  const menuPermissions = await prisma.menu.upsert({
    where: { code: 'RBAC_PERMISSIONS' },
    update: {
      parentId: menuRbacFolder.id,
      title: 'Permissions',
      routePath: '/backoffice/permissions',
      icon: 'key',
      sortOrder: 13,
    },
    create: {
      parentId: menuRbacFolder.id,
      code: 'RBAC_PERMISSIONS',
      title: 'Permissions',
      routePath: '/backoffice/permissions',
      icon: 'key',
      sortOrder: 13,
    },
  });

  const menuMenus = await prisma.menu.upsert({
    where: { code: 'RBAC_MENUS' },
    update: {
      parentId: menuRbacFolder.id,
      title: 'Menus',
      routePath: '/backoffice/menus',
      icon: 'menu',
      sortOrder: 14,
    },
    create: {
      parentId: menuRbacFolder.id,
      code: 'RBAC_MENUS',
      title: 'Menus',
      routePath: '/backoffice/menus',
      icon: 'menu',
      sortOrder: 14,
    },
  });

  const menuOrganizations = await prisma.menu.upsert({
    where: { code: 'RBAC_ORGANIZATIONS' },
    update: {
      parentId: menuRbacFolder.id,
      title: 'Organizations',
      routePath: '/backoffice/organizations',
      icon: 'building',
      sortOrder: 15,
    },
    create: {
      parentId: menuRbacFolder.id,
      code: 'RBAC_ORGANIZATIONS',
      title: 'Organizations',
      routePath: '/backoffice/organizations',
      icon: 'building',
      sortOrder: 15,
    },
  });

  const menuApprovals = await prisma.menu.upsert({
    where: { code: 'RBAC_APPROVALS' },
    update: {
      parentId: menuRbacFolder.id,
      title: 'Maker-Checker Inbox',
      routePath: '/backoffice/approvals',
      icon: 'check-circle',
      sortOrder: 16,
    },
    create: {
      parentId: menuRbacFolder.id,
      code: 'RBAC_APPROVALS',
      title: 'Maker-Checker Inbox',
      routePath: '/backoffice/approvals',
      icon: 'check-circle',
      sortOrder: 16,
    },
  });

  const menuLosFolder = await prisma.menu.upsert({
    where: { code: 'LOS_PDL' },
    update: { title: 'Pre-Departure Loan', icon: 'briefcase', sortOrder: 20, routePath: null },
    create: {
      code: 'LOS_PDL',
      title: 'Pre-Departure Loan',
      icon: 'briefcase',
      sortOrder: 20,
      routePath: null,
    },
  });

  const menuProducts = await prisma.menu.upsert({
    where: { code: 'LOS_PRODUCTS' },
    update: {
      parentId: menuLosFolder.id,
      title: 'Products',
      routePath: '/backoffice/products',
      icon: 'package',
      sortOrder: 20,
    },
    create: {
      parentId: menuLosFolder.id,
      code: 'LOS_PRODUCTS',
      title: 'Products',
      routePath: '/backoffice/products',
      icon: 'package',
      sortOrder: 20,
    },
  });

  const menuSimulator = await prisma.menu.upsert({
    where: { code: 'LOS_SIMULATOR' },
    update: {
      parentId: menuLosFolder.id,
      title: 'Installment Simulator',
      routePath: '/backoffice/simulator',
      icon: 'calculator',
      sortOrder: 20,
    },
    create: {
      parentId: menuLosFolder.id,
      code: 'LOS_SIMULATOR',
      title: 'Installment Simulator',
      routePath: '/backoffice/simulator',
      icon: 'calculator',
      sortOrder: 20,
    },
  });

  const menuBatchIntake = await prisma.menu.upsert({
    where: { code: 'LOS_BATCH_INTAKE' },
    update: {
      parentId: menuLosFolder.id,
      title: 'Batch Applications',
      routePath: '/applicant',
      icon: 'file-spreadsheet',
      sortOrder: 21,
    },
    create: {
      parentId: menuLosFolder.id,
      code: 'LOS_BATCH_INTAKE',
      title: 'Batch Applications',
      routePath: '/applicant',
      icon: 'file-spreadsheet',
      sortOrder: 21,
    },
  });

  const menuP3miAgencies = await prisma.menu.upsert({
    where: { code: 'LOS_P3MI_AGENCIES' },
    update: {
      parentId: menuLosFolder.id,
      title: 'P3MI Agencies',
      routePath: '/backoffice/p3mi-agencies',
      icon: 'building',
      sortOrder: 22,
    },
    create: {
      parentId: menuLosFolder.id,
      code: 'LOS_P3MI_AGENCIES',
      title: 'P3MI Agencies',
      routePath: '/backoffice/p3mi-agencies',
      icon: 'building',
      sortOrder: 22,
    },
  });

  const menuKurPmiApps = await prisma.menu.upsert({
    where: { code: 'LOS_KUR_PMI_APPS' },
    update: {
      parentId: menuLosFolder.id,
      title: 'KUR PMI Applications',
      routePath: '/backoffice/kur-pmi/applications',
      icon: 'file-text',
      sortOrder: 23,
    },
    create: {
      parentId: menuLosFolder.id,
      code: 'LOS_KUR_PMI_APPS',
      title: 'KUR PMI Applications',
      routePath: '/backoffice/kur-pmi/applications',
      icon: 'file-text',
      sortOrder: 23,
    },
  });

  const menuCpmiDocs = await prisma.menu.upsert({
    where: { code: 'LOS_CPMI_DOCS' },
    update: {
      parentId: menuLosFolder.id,
      title: 'CPMI Documents',
      routePath: '/backoffice/kur-pmi/documents',
      icon: 'folder-check',
      sortOrder: 24,
    },
    create: {
      parentId: menuLosFolder.id,
      code: 'LOS_CPMI_DOCS',
      title: 'CPMI Documents',
      routePath: '/backoffice/kur-pmi/documents',
      icon: 'folder-check',
      sortOrder: 24,
    },
  });

  const menuCostItems = await prisma.menu.upsert({
    where: { code: 'LOS_COST_ITEMS' },
    update: {
      parentId: menuLosFolder.id,
      title: 'Placement Cost Items',
      routePath: '/backoffice/kur-pmi/cost-items',
      icon: 'receipt',
      sortOrder: 25,
    },
    create: {
      parentId: menuLosFolder.id,
      code: 'LOS_COST_ITEMS',
      title: 'Placement Cost Items',
      routePath: '/backoffice/kur-pmi/cost-items',
      icon: 'receipt',
      sortOrder: 25,
    },
  });

  const menuBindings: Array<{ menuId: string; permissionCode: string }> = [
    { menuId: menuRoles.id, permissionCode: 'rbac_role:read' },
    { menuId: menuUsers.id, permissionCode: 'rbac_user_role:read' },
    { menuId: menuPermissions.id, permissionCode: 'rbac_role:read' },
    { menuId: menuMenus.id, permissionCode: 'menu:read' },
    { menuId: menuOrganizations.id, permissionCode: 'rbac_role:read' },
    { menuId: menuApprovals.id, permissionCode: 'rbac_approval:read' },
    { menuId: menuProducts.id, permissionCode: 'product:read' },
    { menuId: menuSimulator.id, permissionCode: 'product:read' },
    { menuId: menuBatchIntake.id, permissionCode: 'batch_application:read' },
    { menuId: menuP3miAgencies.id, permissionCode: 'batch_application:read' },
    { menuId: menuKurPmiApps.id, permissionCode: 'batch_application:read' },
    { menuId: menuCpmiDocs.id, permissionCode: 'batch_application:read' },
    { menuId: menuCostItems.id, permissionCode: 'batch_application:read' },
  ];

  for (const binding of menuBindings) {
    const permissionId = permissionMap.get(binding.permissionCode);
    if (permissionId) {
      await prisma.menuPermission.upsert({
        where: { menuId_permissionId: { menuId: binding.menuId, permissionId } },
        update: {},
        create: { menuId: binding.menuId, permissionId },
      });
    }
  }

  // 5. Seed Deterministic RBAC Staff Accounts (Dev Password: Password123!)
  const passwordHash = await bcrypt.hash('Password123!', 10);

  const staffUsers = [
    {
      email: 'superadmin@iblos.co.id',
      fullName: 'Budi Santoso (Superadmin)',
      roleCode: 'SUPERADMIN',
      tenantId: null as string | null,
      branchId: null as string | null,
    },
    {
      email: 'maker@iblos.co.id',
      fullName: 'Siti Rahma (RBAC Maker)',
      roleCode: 'RBAC_MAKER',
      tenantId: tenant.id,
      branchId: null as string | null,
    },
    {
      email: 'checker@iblos.co.id',
      fullName: 'Agus Wijaya (RBAC Checker)',
      roleCode: 'RBAC_CHECKER',
      tenantId: tenant.id,
      branchId: null as string | null,
    },
    {
      email: 'analyst.sby@iblos.co.id',
      fullName: 'Dewi Lestari (Credit Analyst SBY)',
      roleCode: 'CREDIT_ANALYST',
      tenantId: tenant.id,
      branchId: branchSby.id,
    },
  ];

  for (const staff of staffUsers) {
    const user = await prisma.user.upsert({
      where: { email: staff.email },
      update: { fullName: staff.fullName, isActive: true },
      create: {
        email: staff.email,
        fullName: staff.fullName,
        passwordHash,
        isActive: true,
      },
    });

    const roleId = roleMap.get(staff.roleCode);
    if (roleId) {
      const existingAssignment = await prisma.userRole.findFirst({
        where: {
          userId: user.id,
          roleId,
          tenantId: staff.tenantId,
          branchId: staff.branchId,
        },
      });
      if (!existingAssignment) {
        await prisma.userRole.create({
          data: {
            userId: user.id,
            roleId,
            tenantId: staff.tenantId,
            branchId: staff.branchId,
          },
        });
      }
    }
  }

  // 6. Seed Sample P3MI Agencies for KUR PMI Origination
  await prisma.p3miAgency.upsert({
    where: { licenseNumber: 'SIP3MI-2024-001' },
    update: { companyName: 'PT Nusantara Jaya Abadi P3MI', isBlacklisted: false },
    create: {
      licenseNumber: 'SIP3MI-2024-001',
      companyName: 'PT Nusantara Jaya Abadi P3MI',
      isBlacklisted: false,
    },
  });

  await prisma.p3miAgency.upsert({
    where: { licenseNumber: 'SIP3MI-2022-999' },
    update: { companyName: 'PT Blacklisted Agency Contoh', isBlacklisted: true },
    create: {
      licenseNumber: 'SIP3MI-2022-999',
      companyName: 'PT Blacklisted Agency Contoh',
      isBlacklisted: true,
    },
  });

  // 7. Seed PDL Product Parameter Matrix (Versioned Effective-Dated Config)
  const effectiveFrom = new Date('2026-01-01T00:00:00+07:00');
  const pdlProducts = [
    {
      code: 'PDL_JP_12M',
      name: 'PDL Japan 12M',
      destinationCountry: 'JP',
      isActive: true,
      version: {
        status: 'ACTIVE' as const,
        plafondMode: 'RANGE' as const,
        minPlafond: '15000000.00',
        maxPlafond: '85000000.00',
        referencePlafond: '45000000.00',
        totalTenorMonths: 12,
        gracePeriodMonths: 3,
        principalInstalments: 9,
        interestMethod: 'FLAT_MONTHLY' as const,
        interestRateMonthly: '1.85',
        interestRateAnnual: '22.20',
        adminFeePct: '2.00',
        provisiAmount: '900000.00',
        insurancePricingMode: 'AGE_BANDED_TABLE' as const,
        insuranceFlatAmount: '0.00',
        instalmentCurrency: 'IDR',
        settlementCurrency: 'IDR',
        requiresFxConvert: false,
        guaranteeType: 'FULL_P3MI_AVALIS' as const,
        guaranteeCoveragePct: '100.00',
        avalisTriggerDpd: 61,
        partnerCollectionFeeIdr: '100000.00',
        partnerCollectionPayee: 'LPK',
        latePenaltyDailyPct: null,
        latePenaltyMonthlyPct: null,
        latePenaltyPolicyRef: 'SECTION_10_STD',
        complianceRemarks: null,
      },
      tiers: [] as Array<{ plafondAmount: string; cashbackAmount: string }>,
    },
    {
      code: 'PDL_JP_18M',
      name: 'PDL Japan 18M',
      destinationCountry: 'JP',
      isActive: true,
      version: {
        status: 'ACTIVE' as const,
        plafondMode: 'RANGE' as const,
        minPlafond: '15000000.00',
        maxPlafond: '85000000.00',
        referencePlafond: '45000000.00',
        totalTenorMonths: 18,
        gracePeriodMonths: 3,
        principalInstalments: 15,
        interestMethod: 'FLAT_MONTHLY' as const,
        interestRateMonthly: '1.85',
        interestRateAnnual: '22.20',
        adminFeePct: '2.00',
        provisiAmount: '1500000.00',
        insurancePricingMode: 'AGE_BANDED_TABLE' as const,
        insuranceFlatAmount: '0.00',
        instalmentCurrency: 'IDR',
        settlementCurrency: 'IDR',
        requiresFxConvert: false,
        guaranteeType: 'FULL_P3MI_AVALIS' as const,
        guaranteeCoveragePct: '100.00',
        avalisTriggerDpd: 61,
        partnerCollectionFeeIdr: '100000.00',
        partnerCollectionPayee: 'LPK',
        latePenaltyDailyPct: null,
        latePenaltyMonthlyPct: null,
        latePenaltyPolicyRef: 'SECTION_10_STD',
        complianceRemarks: null,
      },
      tiers: [],
    },
    {
      code: 'PDL_JP_36M',
      name: 'PDL Japan 36M',
      destinationCountry: 'JP',
      isActive: false,
      version: {
        status: 'INACTIVE' as const,
        plafondMode: 'RANGE' as const,
        minPlafond: '15000000.00',
        maxPlafond: '85000000.00',
        referencePlafond: '45000000.00',
        totalTenorMonths: 36,
        gracePeriodMonths: 12,
        principalInstalments: 24,
        interestMethod: 'FLAT_MONTHLY' as const,
        interestRateMonthly: '1.85',
        interestRateAnnual: '22.20',
        adminFeePct: '2.00',
        provisiAmount: '0.00',
        insurancePricingMode: 'AGE_BANDED_TABLE' as const,
        insuranceFlatAmount: '0.00',
        instalmentCurrency: 'IDR',
        settlementCurrency: 'IDR',
        requiresFxConvert: false,
        guaranteeType: 'FULL_P3MI_AVALIS' as const,
        guaranteeCoveragePct: '100.00',
        avalisTriggerDpd: 61,
        partnerCollectionFeeIdr: '100000.00',
        partnerCollectionPayee: 'LPK',
        latePenaltyDailyPct: null,
        latePenaltyMonthlyPct: null,
        latePenaltyPolicyRef: 'SECTION_10_STD',
        complianceRemarks: 'Inactive until pricing is issued and effective-rate compliance sign-off is granted.',
      },
      tiers: [],
    },
    {
      code: 'PDL_JP_48M',
      name: 'PDL Japan 48M',
      destinationCountry: 'JP',
      isActive: false,
      version: {
        status: 'INACTIVE' as const,
        plafondMode: 'RANGE' as const,
        minPlafond: '15000000.00',
        maxPlafond: '85000000.00',
        referencePlafond: '45000000.00',
        totalTenorMonths: 48,
        gracePeriodMonths: 12,
        principalInstalments: 36,
        interestMethod: 'FLAT_MONTHLY' as const,
        interestRateMonthly: '1.85',
        interestRateAnnual: '22.20',
        adminFeePct: '2.00',
        provisiAmount: '0.00',
        insurancePricingMode: 'AGE_BANDED_TABLE' as const,
        insuranceFlatAmount: '0.00',
        instalmentCurrency: 'IDR',
        settlementCurrency: 'IDR',
        requiresFxConvert: false,
        guaranteeType: 'FULL_P3MI_AVALIS' as const,
        guaranteeCoveragePct: '100.00',
        avalisTriggerDpd: 61,
        partnerCollectionFeeIdr: '100000.00',
        partnerCollectionPayee: 'LPK',
        latePenaltyDailyPct: null,
        latePenaltyMonthlyPct: null,
        latePenaltyPolicyRef: 'SECTION_10_STD',
        complianceRemarks: 'Inactive until pricing is issued and effective-rate compliance sign-off is granted.',
      },
      tiers: [],
    },
    {
      code: 'PDL_KR_12M',
      name: 'PDL Korea 12M',
      destinationCountry: 'KR',
      isActive: true,
      version: {
        status: 'ACTIVE' as const,
        plafondMode: 'RANGE' as const,
        minPlafond: '70000000.00',
        maxPlafond: '130000000.00',
        referencePlafond: '76087000.00',
        totalTenorMonths: 12,
        gracePeriodMonths: 3,
        principalInstalments: 9,
        interestMethod: 'FLAT_MONTHLY' as const,
        interestRateMonthly: '2.00',
        interestRateAnnual: '24.00',
        adminFeePct: '2.00',
        provisiAmount: '0.00',
        insurancePricingMode: 'AGE_BANDED_TABLE' as const,
        insuranceFlatAmount: '0.00',
        instalmentCurrency: 'IDR',
        settlementCurrency: 'IDR',
        requiresFxConvert: false,
        guaranteeType: 'REFERRAL_ONLY' as const,
        guaranteeCoveragePct: '0.00',
        avalisTriggerDpd: null,
        partnerCollectionFeeIdr: '0.00',
        partnerCollectionPayee: null,
        latePenaltyDailyPct: null,
        latePenaltyMonthlyPct: null,
        latePenaltyPolicyRef: 'SECTION_10_STD',
        complianceRemarks: null,
      },
      tiers: [],
    },
    {
      code: 'PDL_TW_7M',
      name: 'PDL Taiwan 7M',
      destinationCountry: 'TW',
      isActive: true,
      version: {
        status: 'ACTIVE' as const,
        plafondMode: 'FIXED_TIERS' as const,
        minPlafond: '35000000.00',
        maxPlafond: '38000000.00',
        referencePlafond: '35000000.00',
        totalTenorMonths: 7,
        gracePeriodMonths: 0,
        principalInstalments: 7,
        interestMethod: 'FLAT_MONTHLY' as const,
        interestRateMonthly: '1.90',
        interestRateAnnual: '22.80',
        adminFeePct: '1.00',
        provisiAmount: '0.00',
        insurancePricingMode: 'AGE_BANDED_TABLE' as const,
        insuranceFlatAmount: '0.00',
        instalmentCurrency: 'TWD',
        settlementCurrency: 'IDR',
        requiresFxConvert: true,
        guaranteeType: 'PENDING_CONFIRM' as const,
        guaranteeCoveragePct: '0.00',
        avalisTriggerDpd: null,
        partnerCollectionFeeIdr: '0.00',
        partnerCollectionPayee: null,
        latePenaltyDailyPct: '0.17',
        latePenaltyMonthlyPct: '5.00',
        latePenaltyPolicyRef: null,
        complianceRemarks: null,
      },
      tiers: [
        { plafondAmount: '35000000.00', cashbackAmount: '3000000.00' },
        { plafondAmount: '38000000.00', cashbackAmount: '3500000.00' },
      ],
    },
    {
      code: 'PDL_TW_8M',
      name: 'PDL Taiwan 8M',
      destinationCountry: 'TW',
      isActive: true,
      version: {
        status: 'ACTIVE' as const,
        plafondMode: 'FIXED_TIERS' as const,
        minPlafond: '35000000.00',
        maxPlafond: '38000000.00',
        referencePlafond: '38000000.00',
        totalTenorMonths: 8,
        gracePeriodMonths: 0,
        principalInstalments: 8,
        interestMethod: 'FLAT_MONTHLY' as const,
        interestRateMonthly: '1.90',
        interestRateAnnual: '22.80',
        adminFeePct: '1.00',
        provisiAmount: '0.00',
        insurancePricingMode: 'AGE_BANDED_TABLE' as const,
        insuranceFlatAmount: '0.00',
        instalmentCurrency: 'TWD',
        settlementCurrency: 'IDR',
        requiresFxConvert: true,
        guaranteeType: 'PENDING_CONFIRM' as const,
        guaranteeCoveragePct: '0.00',
        avalisTriggerDpd: null,
        partnerCollectionFeeIdr: '0.00',
        partnerCollectionPayee: null,
        latePenaltyDailyPct: '0.17',
        latePenaltyMonthlyPct: '5.00',
        latePenaltyPolicyRef: null,
        complianceRemarks: null,
      },
      tiers: [
        { plafondAmount: '35000000.00', cashbackAmount: '3000000.00' },
        { plafondAmount: '38000000.00', cashbackAmount: '3500000.00' },
      ],
    },
  ];

  for (const item of pdlProducts) {
    const product = await prisma.product.upsert({
      where: { code: item.code },
      update: {
        name: item.name,
        destinationCountry: item.destinationCountry,
        isActive: item.isActive,
        tenantId: tenant.id,
      },
      create: {
        code: item.code,
        name: item.name,
        destinationCountry: item.destinationCountry,
        isActive: item.isActive,
        tenantId: tenant.id,
      },
    });

    const version = await prisma.productVersion.upsert({
      where: { productId_versionNumber: { productId: product.id, versionNumber: 1 } },
      update: {
        ...item.version,
        effectiveFrom,
      },
      create: {
        productId: product.id,
        versionNumber: 1,
        effectiveFrom,
        ...item.version,
      },
    });

    for (const tier of item.tiers) {
      await prisma.productPlafondTier.upsert({
        where: {
          productVersionId_plafondAmount: {
            productVersionId: version.id,
            plafondAmount: tier.plafondAmount,
          },
        },
        update: { cashbackAmount: tier.cashbackAmount },
        create: {
          productVersionId: version.id,
          plafondAmount: tier.plafondAmount,
          cashbackAmount: tier.cashbackAmount,
        },
      });
    }
  }

  console.log('Seed completed: Tenants, Branches, Permissions, Roles, Menus, RBAC Staff, P3MI Agencies, and PDL Products initialized.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
