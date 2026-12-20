import { z } from 'zod';

const Decimal18_2Regex = /^\d{1,16}(\.\d{1,2})?$/;
const Decimal5_2Regex = /^\d{1,3}(\.\d{1,2})?$/;

export const ProductVersionStatusEnum = z.enum([
  'DRAFT',
  'PENDING_COMPLIANCE',
  'ACTIVE',
  'SUPERSEDED',
  'INACTIVE',
]);
export type ProductVersionStatus = z.infer<typeof ProductVersionStatusEnum>;

export const PlafondModeEnum = z.enum(['RANGE', 'FIXED_TIERS']);
export type PlafondMode = z.infer<typeof PlafondModeEnum>;

export const InterestCalculationMethodEnum = z.enum(['FLAT_MONTHLY', 'EFFECTIVE_ANNUM']);
export type InterestCalculationMethod = z.infer<typeof InterestCalculationMethodEnum>;

export const CorporateGuaranteeTypeEnum = z.enum([
  'FULL_P3MI_AVALIS',
  'REFERRAL_ONLY',
  'PENDING_CONFIRM',
  'NONE',
]);
export type CorporateGuaranteeType = z.infer<typeof CorporateGuaranteeTypeEnum>;

export const InsurancePricingModeEnum = z.enum([
  'NONE',
  'AGE_BANDED_TABLE',
  'FLAT_PERCENTAGE',
]);
export type InsurancePricingMode = z.infer<typeof InsurancePricingModeEnum>;

export const ProductPlafondTierInputSchema = z.object({
  plafondAmount: z
    .string()
    .regex(Decimal18_2Regex, 'plafondAmount must be a fixed-point decimal string (max 18,2)'),
  cashbackAmount: z
    .string()
    .regex(Decimal18_2Regex, 'cashbackAmount must be a fixed-point decimal string (max 18,2)')
    .default('0.00'),
});
export type ProductPlafondTierInput = z.infer<typeof ProductPlafondTierInputSchema>;

export const ProductPlafondTierDtoSchema = ProductPlafondTierInputSchema.extend({
  id: z.string().uuid(),
});
export type ProductPlafondTierDto = z.infer<typeof ProductPlafondTierDtoSchema>;

export const ProductVersionDtoSchema = z.object({
  id: z.string().uuid(),
  productId: z.string().uuid(),
  versionNumber: z.number().int().positive(),
  status: ProductVersionStatusEnum,
  effectiveFrom: z.string().datetime(),
  effectiveTo: z.string().datetime().nullable(),
  plafondMode: PlafondModeEnum,
  minPlafond: z.string(),
  maxPlafond: z.string(),
  referencePlafond: z.string().nullable(),
  totalTenorMonths: z.number().int().positive(),
  gracePeriodMonths: z.number().int().min(0),
  principalInstalments: z.number().int().positive(),
  interestMethod: InterestCalculationMethodEnum,
  interestRateMonthly: z.string(),
  interestRateAnnual: z.string(),
  adminFeePct: z.string(),
  provisiAmount: z.string(),
  insurancePricingMode: InsurancePricingModeEnum,
  insuranceFlatAmount: z.string(),
  instalmentCurrency: z.string().length(3),
  settlementCurrency: z.string().length(3),
  requiresFxConvert: z.boolean(),
  guaranteeType: CorporateGuaranteeTypeEnum,
  guaranteeCoveragePct: z.string(),
  avalisTriggerDpd: z.number().int().nullable(),
  partnerCollectionFeeIdr: z.string(),
  partnerCollectionPayee: z.string().nullable(),
  latePenaltyDailyPct: z.string().nullable(),
  latePenaltyMonthlyPct: z.string().nullable(),
  latePenaltyPolicyRef: z.string().nullable(),
  approvedById: z.string().uuid().nullable(),
  approvedAt: z.string().datetime().nullable(),
  complianceRemarks: z.string().nullable(),
  plafondTiers: z.array(ProductPlafondTierDtoSchema),
});
export type ProductVersionDto = z.infer<typeof ProductVersionDtoSchema>;

export const ProductDtoSchema = z.object({
  id: z.string().uuid(),
  tenantId: z.string().uuid().nullable(),
  code: z.string().min(1).max(64),
  name: z.string().min(1).max(128),
  destinationCountry: z.string().length(2),
  isActive: z.boolean(),
  activeVersion: ProductVersionDtoSchema.nullable(),
  latestVersion: ProductVersionDtoSchema.nullable(),
  versions: z.array(ProductVersionDtoSchema),
});
export type ProductDto = z.infer<typeof ProductDtoSchema>;

const ProductVersionPayloadBaseSchema = z.object({
  status: ProductVersionStatusEnum.default('ACTIVE'),
  effectiveFrom: z.string().datetime(),
  plafondMode: PlafondModeEnum.default('RANGE'),
  minPlafond: z
    .string()
    .regex(Decimal18_2Regex, 'minPlafond must be a fixed-point decimal string'),
  maxPlafond: z
    .string()
    .regex(Decimal18_2Regex, 'maxPlafond must be a fixed-point decimal string'),
  referencePlafond: z
    .string()
    .regex(Decimal18_2Regex, 'referencePlafond must be a fixed-point decimal string')
    .nullable()
    .optional(),
  totalTenorMonths: z.number().int().min(1).max(60),
  gracePeriodMonths: z.number().int().refine((v) => v === 0 || v === 3 || v === 12, {
    message: 'gracePeriodMonths must be 0, 3, or 12',
  }),
  principalInstalments: z.number().int().min(1).max(60),
  interestMethod: InterestCalculationMethodEnum.default('FLAT_MONTHLY'),
  interestRateMonthly: z
    .string()
    .regex(Decimal5_2Regex, 'interestRateMonthly must be a valid decimal percentage'),
  interestRateAnnual: z
    .string()
    .regex(Decimal5_2Regex, 'interestRateAnnual must be a valid decimal percentage'),
  adminFeePct: z
    .string()
    .regex(Decimal5_2Regex, 'adminFeePct must be a valid decimal percentage'),
  provisiAmount: z
    .string()
    .regex(Decimal18_2Regex, 'provisiAmount must be a fixed-point decimal string')
    .default('0.00'),
  insurancePricingMode: InsurancePricingModeEnum.default('AGE_BANDED_TABLE'),
  insuranceFlatAmount: z
    .string()
    .regex(Decimal18_2Regex, 'insuranceFlatAmount must be a fixed-point decimal string')
    .default('0.00'),
  instalmentCurrency: z
    .string()
    .length(3)
    .regex(/^[A-Z]{3}$/, 'Use ISO 4217 currency code')
    .default('IDR'),
  settlementCurrency: z
    .string()
    .length(3)
    .regex(/^[A-Z]{3}$/, 'Use ISO 4217 currency code')
    .default('IDR'),
  requiresFxConvert: z.boolean().default(false),
  guaranteeType: CorporateGuaranteeTypeEnum.default('NONE'),
  guaranteeCoveragePct: z
    .string()
    .regex(Decimal5_2Regex, 'guaranteeCoveragePct must be a valid decimal percentage')
    .default('0.00'),
  avalisTriggerDpd: z.number().int().min(1).max(365).nullable().optional(),
  partnerCollectionFeeIdr: z
    .string()
    .regex(Decimal18_2Regex, 'partnerCollectionFeeIdr must be a fixed-point decimal string')
    .default('0.00'),
  partnerCollectionPayee: z.string().max(32).nullable().optional(),
  latePenaltyDailyPct: z
    .string()
    .regex(Decimal5_2Regex, 'latePenaltyDailyPct must be a valid decimal percentage')
    .nullable()
    .optional(),
  latePenaltyMonthlyPct: z
    .string()
    .regex(Decimal5_2Regex, 'latePenaltyMonthlyPct must be a valid decimal percentage')
    .nullable()
    .optional(),
  latePenaltyPolicyRef: z.string().max(64).nullable().optional(),
  complianceRemarks: z.string().max(1000).nullable().optional(),
  plafondTiers: z.array(ProductPlafondTierInputSchema).default([]),
});

export const ProductVersionPayloadSchema = ProductVersionPayloadBaseSchema.superRefine(
  (data, ctx) => {
    if (data.gracePeriodMonths + data.principalInstalments !== data.totalTenorMonths) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['principalInstalments'],
        message: 'gracePeriodMonths + principalInstalments must equal totalTenorMonths',
      });
    }
    if (data.plafondMode === 'FIXED_TIERS' && data.plafondTiers.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['plafondTiers'],
        message: 'At least one plafond tier is required when plafondMode is FIXED_TIERS',
      });
    }
  },
);
export type ProductVersionPayload = z.infer<typeof ProductVersionPayloadSchema>;

export const CreateProductPayloadSchema = z.object({
  code: z
    .string()
    .min(2)
    .max(64)
    .regex(/^[A-Z0-9_]+$/, 'Product code must be uppercase alphanumeric with underscores'),
  name: z.string().min(2).max(128),
  destinationCountry: z
    .string()
    .length(2)
    .regex(/^[A-Z]{2}$/, 'Use ISO 3166-1 alpha-2 country code'),
  isActive: z.boolean().default(true),
  version: ProductVersionPayloadSchema,
});
export type CreateProductPayload = z.infer<typeof CreateProductPayloadSchema>;

export const UpdateProductPayloadSchema = z.object({
  name: z.string().min(2).max(128),
  destinationCountry: z
    .string()
    .length(2)
    .regex(/^[A-Z]{2}$/, 'Use ISO 3166-1 alpha-2 country code'),
  isActive: z.boolean(),
  version: ProductVersionPayloadSchema,
});
export type UpdateProductPayload = z.infer<typeof UpdateProductPayloadSchema>;
