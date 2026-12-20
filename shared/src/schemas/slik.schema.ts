import { z } from 'zod';
import { MonetaryStringSchema } from './application.schema.js';

export const SlikCollectibilityEnum = z.enum(['1', '2', '3', '4', '5']);
export type SlikCollectibility = z.infer<typeof SlikCollectibilityEnum>;

export const SlikFacilitySchema = z.object({
  lenderName: z.string().min(1),
  facilityType: z.string().min(1),
  plafond: MonetaryStringSchema,
  outstandingBalance: MonetaryStringSchema,
  monthlyInstallment: MonetaryStringSchema,
  collectibility: SlikCollectibilityEnum,
  maxDpdLast12Months: z.number().int().min(0),
});
export type SlikFacility = z.infer<typeof SlikFacilitySchema>;

export const SlikCallbackPayloadSchema = z.object({
  inquiryReferenceId: z.string().min(1),
  applicationId: z.string().uuid(),
  retrievedAt: z.string().datetime(),
  worstCollectibility: SlikCollectibilityEnum,
  totalActiveFacilities: z.number().int().min(0),
  totalMonthlyObligation: MonetaryStringSchema,
  parsedFacilities: z.array(SlikFacilitySchema),
  rawResponseMasked: z.record(z.unknown()),
});
export type SlikCallbackPayload = z.infer<typeof SlikCallbackPayloadSchema>;
