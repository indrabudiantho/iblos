import { z } from 'zod';

const Decimal18_2Regex = /^\d{1,16}(\.\d{1,2})?$/;
const DateIsoRegex = /^\d{4}-\d{2}-\d{2}$/;

export const SimulateInstallmentRequestSchema = z.object({
  productVersionId: z.string().uuid(),
  plafond: z
    .string()
    .regex(Decimal18_2Regex, 'plafond must be a valid fixed-point decimal string (max 18,2)'),
  akadDate: z
    .string()
    .regex(DateIsoRegex, 'akadDate must use YYYY-MM-DD format')
    .optional(),
});
export type SimulateInstallmentRequest = z.infer<typeof SimulateInstallmentRequestSchema>;

export const AmortizationScheduleRowSchema = z.object({
  month: z.number().int().positive(),
  dueDate: z.string().regex(DateIsoRegex),
  isGracePeriod: z.boolean(),
  principal: z.string(),
  interest: z.string(),
  instalment: z.string(),
  outstanding: z.string(),
});
export type AmortizationScheduleRow = z.infer<typeof AmortizationScheduleRowSchema>;

export const SimulateInstallmentSummarySchema = z.object({
  plafond: z.string(),
  totalTenorMonths: z.number().int().positive(),
  gracePeriodMonths: z.number().int().min(0),
  principalInstalments: z.number().int().positive(),
  flatRateMonthlyPct: z.string(),
  flatRateAnnualPct: z.string(),
  effectiveRateMonthlyPct: z.string(),
  effectiveRateAnnualNominalPct: z.string(),
  effectiveRateAnnualCompoundedPct: z.string(),
  monthlyInterest: z.string(),
  gracePeriodInstalment: z.string(),
  gracePeriodHold: z.string(),
  monthlyPrincipal: z.string(),
  finalMonthPrincipal: z.string(),
  principalRemainder: z.string(),
  normalInstalment: z.string(),
  finalMonthInstalment: z.string(),
  totalPrincipal: z.string(),
  totalInterest: z.string(),
  totalRepayment: z.string(),
  adminFeePct: z.string(),
  adminFee: z.string(),
  provisiAmount: z.string(),
  cashbackAmount: z.string(),
  partnerCollectionFeeMonthly: z.string(),
  netDisbursementEstimate: z.string(),
  instalmentCurrency: z.string().length(3),
  requiresFxConvert: z.boolean(),
});
export type SimulateInstallmentSummary = z.infer<typeof SimulateInstallmentSummarySchema>;

export const SimulateInstallmentResponseSchema = z.object({
  product: z.object({
    id: z.string().uuid(),
    code: z.string(),
    name: z.string(),
    destinationCountry: z.string(),
    versionId: z.string().uuid(),
    versionNumber: z.number().int().positive(),
    status: z.string(),
  }),
  akadDate: z.string().regex(DateIsoRegex),
  summary: SimulateInstallmentSummarySchema,
  schedule: z.array(AmortizationScheduleRowSchema),
});
export type SimulateInstallmentResponse = z.infer<typeof SimulateInstallmentResponseSchema>;
