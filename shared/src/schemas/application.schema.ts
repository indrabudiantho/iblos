import { z } from 'zod';

/**
 * Fixed-point decimal string pattern for IDR monetary amounts (Decimal(18,2)).
 * Never use JS floating-point numbers for money.
 */
export const MonetaryStringSchema = z
  .string()
  .regex(/^\d{1,16}(\.\d{1,2})?$/, 'Must be a valid fixed-point decimal string (up to 2 decimal places)');

/**
 * Fixed-point decimal string pattern for percentages, rates, DSR, and match scores (Decimal(5,2)).
 */
export const RateStringSchema = z
  .string()
  .regex(/^\d{1,3}(\.\d{1,2})?$/, 'Must be a valid rate decimal string (e.g. "12.50")');

export const LoanApplicationStatusEnum = z.enum([
  'DRAFT',
  'BATCH_UPLOADED',
  'VERIFICATION_PENDING',
  'RAC_PASSED',
  'RAC_FAILED',
  'DISBURSEMENT_REQUESTED',
  'AKAD_SIGNED',
  'DISBURSED',
  'ACTIVE_REPAYMENT',
  'CLOSED',
  'REJECTED',
]);
export type LoanApplicationStatus = z.infer<typeof LoanApplicationStatusEnum>;

export const BatchApplicationIntakeItemSchema = z.object({
  nik: z.string().regex(/^\d{16}$/, 'Indonesian NIK must be exactly 16 digits'),
  fullName: z.string().min(2).max(150),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  destinationCountry: z.string().min(2).max(64),
  requestedPrincipal: MonetaryStringSchema,
  tenorMonths: z.number().int().min(1).max(60),
  monthlyIncome: MonetaryStringSchema,
});
export type BatchApplicationIntakeItem = z.infer<typeof BatchApplicationIntakeItemSchema>;

export const CreateBatchApplicationSchema = z.object({
  partnerCode: z.string().min(2).max(64),
  batchReference: z.string().min(3).max(100),
  items: z.array(BatchApplicationIntakeItemSchema).min(1).max(500),
});
export type CreateBatchApplication = z.infer<typeof CreateBatchApplicationSchema>;
