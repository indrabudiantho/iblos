import { describe, expect, it } from 'vitest';
import { CreateProductPayloadSchema } from '@iblos/shared';
import {
  CreateKurPmiApplicationSchema,
  VerifyMigrantDocumentSchema,
} from '../src/validators/kur-pmi.validator.js';
import { sumPlacementCostsIdr } from '../src/services/kur-pmi.service.js';
import { isAllowedLoanTransition } from '../src/services/loan-state-machine.service.js';

describe('KUR PMI Validators & Financial Math', () => {
  const validPayload = {
    productVersionId: '22222222-2222-2222-2222-222222222222',
    requestedLoanAmount: '45000000.00',
    requestedTenorMonths: 12,
    interestRateAnnual: '22.20',
    migrantWorker: {
      nik: '3578011205950001',
      fullName: 'Siti Aminah',
      birthPlace: 'Surabaya',
      birthDate: '1995-05-12',
      gender: 'FEMALE' as const,
      motherMaidenName: 'Sulastri',
      kkNumber: '3578010101100002',
      maritalStatus: 'SINGLE' as const,
      phoneNumber: '+6281234567890',
      ktpAddress: 'Jl. Ahmad Yani No. 10, Surabaya',
      siskop2miId: 'SISKOP-2026-000123',
      p3miCompanyId: '11111111-1111-1111-1111-111111111111',
      placementContractNo: 'PKP-2026-001',
      jobContractNo: 'PK-JP-2026-001',
      destinationCountry: 'JP',
      employerName: 'Sakura Care Co., Ltd.',
      jobSector: 'FORMAL' as const,
      jobRole: 'Caregiver (Kaigo)',
      contractDurationMonths: 36,
      monthlySalaryForeign: '185000.00',
      salaryCurrency: 'JPY',
      emergencyContactName: 'Ahmad Fauzi',
      emergencyContactRel: 'PARENT' as const,
      emergencyContactPhone: '+6281299988877',
    },
  };

  it('accepts a valid KUR PMI application payload', () => {
    const res = CreateKurPmiApplicationSchema.safeParse(validPayload);
    expect(res.success).toBe(true);
  });

  it('rejects MARRIED applicant without spouseNik and spouseName', () => {
    const res = CreateKurPmiApplicationSchema.safeParse({
      ...validPayload,
      migrantWorker: {
        ...validPayload.migrantWorker,
        maritalStatus: 'MARRIED',
      },
    });
    expect(res.success).toBe(false);
    if (!res.success) {
      const fields = res.error.issues.map((i) => i.path.join('.'));
      expect(fields).toContain('migrantWorker.spouseNik');
      expect(fields).toContain('migrantWorker.spouseName');
    }
  });

  it('rejects requestedTenorMonths exceeding contractDurationMonths', () => {
    const res = CreateKurPmiApplicationSchema.safeParse({
      ...validPayload,
      requestedTenorMonths: 36,
      migrantWorker: {
        ...validPayload.migrantWorker,
        contractDurationMonths: 24,
      },
    });
    expect(res.success).toBe(false);
  });

  it('requires rejectionReason when rejecting a document', () => {
    const res = VerifyMigrantDocumentSchema.safeParse({
      verificationStatus: 'REJECTED',
    });
    expect(res.success).toBe(false);
  });

  it('sums placement cost items with penny-exact decimal.js precision', () => {
    const total = sumPlacementCostsIdr([
      '1500000.10',
      '4250000.20',
      '8750000.05',
      '500000.65',
    ]);
    expect(total).toBe('15000001.00');
  });

  it('enforces valid directed edges in LoanStateMachineService', () => {
    expect(isAllowedLoanTransition('DRAFT', 'SUBMITTED')).toBe(true);
    expect(isAllowedLoanTransition('SUBMITTED', 'UNDER_REVIEW_SLIK')).toBe(true);
    expect(isAllowedLoanTransition('UNDER_REVIEW_SLIK', 'RAC_APPROVED')).toBe(true);
    expect(isAllowedLoanTransition('DRAFT', 'DISBURSED')).toBe(false);
    expect(isAllowedLoanTransition('RAC_REJECTED', 'RAC_APPROVED')).toBe(false);
  });

  it('validates PDL Product Maker-Checker payload constraints', () => {
    const validProduct = CreateProductPayloadSchema.safeParse({
      code: 'PDL_TW_7M',
      name: 'PDL Taiwan 7M',
      destinationCountry: 'TW',
      isActive: true,
      version: {
        status: 'ACTIVE',
        effectiveFrom: '2026-01-01T00:00:00.000Z',
        plafondMode: 'FIXED_TIERS',
        minPlafond: '35000000.00',
        maxPlafond: '38000000.00',
        referencePlafond: '35000000.00',
        totalTenorMonths: 7,
        gracePeriodMonths: 0,
        principalInstalments: 7,
        interestMethod: 'FLAT_MONTHLY',
        interestRateMonthly: '1.90',
        interestRateAnnual: '22.80',
        adminFeePct: '1.00',
        provisiAmount: '0.00',
        insurancePricingMode: 'AGE_BANDED_TABLE',
        insuranceFlatAmount: '0.00',
        instalmentCurrency: 'TWD',
        settlementCurrency: 'IDR',
        requiresFxConvert: true,
        guaranteeType: 'PENDING_CONFIRM',
        guaranteeCoveragePct: '0.00',
        partnerCollectionFeeIdr: '0.00',
        latePenaltyDailyPct: '0.17',
        latePenaltyMonthlyPct: '5.00',
        plafondTiers: [
          { plafondAmount: '35000000.00', cashbackAmount: '3000000.00' },
          { plafondAmount: '38000000.00', cashbackAmount: '3500000.00' },
        ],
      },
    });
    expect(validProduct.success).toBe(true);

    const invalidGrace = CreateProductPayloadSchema.safeParse({
      code: 'PDL_JP_BAD',
      name: 'Invalid Grace',
      destinationCountry: 'JP',
      version: {
        effectiveFrom: '2026-01-01T00:00:00.000Z',
        minPlafond: '15000000.00',
        maxPlafond: '85000000.00',
        totalTenorMonths: 12,
        gracePeriodMonths: 6,
        principalInstalments: 6,
        interestRateMonthly: '1.85',
        interestRateAnnual: '22.20',
        adminFeePct: '2.00',
      },
    });
    expect(invalidGrace.success).toBe(false);
  });
});
