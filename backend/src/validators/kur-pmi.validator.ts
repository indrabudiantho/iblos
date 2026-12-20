import { z } from 'zod';

const Decimal18_2Regex = /^\d{1,16}(\.\d{1,2})?$/;
const Decimal5_2Regex = /^\d{1,3}(\.\d{1,2})?$/;
const DateIsoRegex = /^\d{4}-\d{2}-\d{2}$/;

export const GenderSchema = z.enum(['MALE', 'FEMALE']);
export const MaritalStatusSchema = z.enum(['SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWED']);
export const JobSectorSchema = z.enum(['FORMAL', 'INFORMAL']);
export const EmergencyRelationSchema = z.enum(['SPOUSE', 'PARENT', 'SIBLING', 'CHILD']);

export const DocumentTypeSchema = z.enum([
  'E_KTP',
  'KK',
  'MARRIAGE_CERT',
  'DIVORCE_CERT',
  'SPOUSE_DEATH_CERT',
  'SPOUSE_E_KTP',
  'NPWP',
  'PASSPORT',
  'WORK_VISA',
  'PLACEMENT_CONTRACT',
  'JOB_CONTRACT',
  'MEDICAL_CERT',
  'COMPETENCY_CERT',
  'BP3MI_RECOMMENDATION',
  'BPJS_TK_POLICY',
]);

export const VerificationStatusSchema = z.enum(['PENDING', 'VERIFIED', 'REJECTED', 'EXPIRED']);

export const CostCategorySchema = z.enum([
  'MEDICAL_CHECKUP',
  'TRAINING_CERTIFICATION',
  'PASSPORT_VISA',
  'AIRFARE_TICKET',
  'INSURANCE_BPJS',
  'AGENCY_SERVICE_FEE',
  'OTHER',
]);

export const LoanApplicationIdParamSchema = z.object({
  id: z.string().uuid(),
});

export const DocumentIdParamSchema = z.object({
  id: z.string().uuid(),
  docId: z.string().uuid(),
});

export const CreateKurPmiApplicationSchema = z
  .object({
    productVersionId: z.string().uuid(),
    requestedLoanAmount: z
      .string()
      .regex(Decimal18_2Regex, 'Must be a valid fixed-point decimal string (max 18,2)'),
    requestedTenorMonths: z.number().int().min(1).max(60),
    interestRateAnnual: z
      .string()
      .regex(Decimal5_2Regex, 'Must be a valid annual interest rate (e.g. "22.20")')
      .optional(),

    migrantWorker: z.object({
      // Civil & Identity
      nik: z.string().regex(/^\d{16}$/, 'Indonesian NIK must be exactly 16 digits'),
      fullName: z.string().min(2).max(150),
      birthPlace: z.string().min(2).max(100),
      birthDate: z.string().regex(DateIsoRegex, 'Use YYYY-MM-DD format'),
      gender: GenderSchema,
      motherMaidenName: z.string().min(2).max(150),
      kkNumber: z.string().regex(/^\d{16}$/, 'Indonesian KK number must be exactly 16 digits'),
      npwp: z
        .string()
        .regex(/^\d{15,16}$/, 'NPWP must be 15 or 16 digits')
        .nullable()
        .optional(),
      maritalStatus: MaritalStatusSchema,
      spouseNik: z
        .string()
        .regex(/^\d{16}$/, 'Spouse NIK must be exactly 16 digits')
        .nullable()
        .optional(),
      spouseName: z.string().min(2).max(150).nullable().optional(),
      phoneNumber: z.string().min(8).max(20),
      ktpAddress: z.string().min(5).max(1000),

      // SISKOP2MI & Regulatory
      siskop2miId: z.string().min(3).max(50),
      bp3miRecNumber: z.string().max(100).nullable().optional(),
      bp3miRecDate: z.string().regex(DateIsoRegex).nullable().optional(),
      bpjsTkNumber: z.string().max(30).nullable().optional(),

      // Placement & Employment
      p3miCompanyId: z.string().uuid(),
      placementContractNo: z.string().min(3).max(100),
      jobContractNo: z.string().min(3).max(100),
      destinationCountry: z
        .string()
        .length(2)
        .regex(/^[A-Z]{2}$/, 'Use ISO 3166-1 alpha-2 country code (e.g. JP, TW, SG)'),
      employerName: z.string().min(2).max(150),
      jobSector: JobSectorSchema,
      jobRole: z.string().min(2).max(100),
      contractDurationMonths: z.number().int().min(6).max(60),
      monthlySalaryForeign: z
        .string()
        .regex(Decimal18_2Regex, 'Must be a valid fixed-point decimal string'),
      salaryCurrency: z
        .string()
        .length(3)
        .regex(/^[A-Z]{3}$/, 'Use ISO 4217 currency code (e.g. JPY, TWD, SGD)'),

      // Travel & Immigration
      passportNumber: z.string().max(20).nullable().optional(),
      passportExpiryDate: z.string().regex(DateIsoRegex).nullable().optional(),
      visaNumber: z.string().max(50).nullable().optional(),

      // Emergency Contact
      emergencyContactName: z.string().min(2).max(150),
      emergencyContactRel: EmergencyRelationSchema,
      emergencyContactPhone: z.string().min(8).max(20),
    }),
  })
  .superRefine((data, ctx) => {
    if (data.migrantWorker.maritalStatus === 'MARRIED') {
      if (!data.migrantWorker.spouseNik) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['migrantWorker', 'spouseNik'],
          message: 'spouseNik is required when maritalStatus is MARRIED',
        });
      }
      if (!data.migrantWorker.spouseName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['migrantWorker', 'spouseName'],
          message: 'spouseName is required when maritalStatus is MARRIED',
        });
      }
    }

    if (data.requestedTenorMonths > data.migrantWorker.contractDurationMonths) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['requestedTenorMonths'],
        message: 'requestedTenorMonths cannot exceed employment contractDurationMonths',
      });
    }
  });

export type CreateKurPmiApplicationInput = z.infer<typeof CreateKurPmiApplicationSchema>;

export const UpsertMigrantDocumentSchema = z.object({
  documentType: DocumentTypeSchema,
  documentNumber: z.string().max(100).nullable().optional(),
  fileUrl: z.string().url(),
  mimeType: z.string().min(3).max(50),
  fileSizeBytes: z.number().int().positive().max(20 * 1024 * 1024),
  ocrExtractedData: z.record(z.unknown()).nullable().optional(),
  expiresAt: z.string().regex(DateIsoRegex).nullable().optional(),
});
export type UpsertMigrantDocumentInput = z.infer<typeof UpsertMigrantDocumentSchema>;

export const VerifyMigrantDocumentSchema = z
  .object({
    verificationStatus: z.enum(['VERIFIED', 'REJECTED', 'EXPIRED']),
    rejectionReason: z.string().max(500).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.verificationStatus === 'REJECTED' && !data.rejectionReason?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rejectionReason'],
        message: 'rejectionReason is required when rejecting a document',
      });
    }
  });
export type VerifyMigrantDocumentInput = z.infer<typeof VerifyMigrantDocumentSchema>;

export const CreateCostItemSchema = z.object({
  category: CostCategorySchema,
  description: z.string().min(2).max(255),
  amountIdr: z
    .string()
    .regex(Decimal18_2Regex, 'amountIdr must be a valid fixed-point decimal string'),
  isVerified: z.boolean().default(false),
  receiptDocId: z.string().uuid().nullable().optional(),
});
export type CreateCostItemInput = z.infer<typeof CreateCostItemSchema>;

export const SubmitApplicationSchema = z.object({
  remarks: z.string().max(500).optional(),
});
export type SubmitApplicationInput = z.infer<typeof SubmitApplicationSchema>;

// --- P3MI Agency CRUD ---
export const P3miAgencyIdParamSchema = z.object({
  id: z.string().uuid(),
});

export const CreateP3miAgencySchema = z.object({
  licenseNumber: z.string().min(3).max(100),
  companyName: z.string().min(2).max(150),
  isBlacklisted: z.boolean().default(false),
});
export type CreateP3miAgencyInput = z.infer<typeof CreateP3miAgencySchema>;

export const UpdateP3miAgencySchema = z.object({
  companyName: z.string().min(2).max(150),
  isBlacklisted: z.boolean(),
});
export type UpdateP3miAgencyInput = z.infer<typeof UpdateP3miAgencySchema>;

// --- Update DRAFT KUR PMI Application & CPMI Profile ---
export const UpdateKurPmiApplicationSchema = z
  .object({
    productVersionId: z.string().uuid(),
    requestedLoanAmount: z
      .string()
      .regex(Decimal18_2Regex, 'Must be a valid fixed-point decimal string (max 18,2)'),
    requestedTenorMonths: z.number().int().min(1).max(60),
    interestRateAnnual: z
      .string()
      .regex(Decimal5_2Regex, 'Must be a valid annual interest rate (e.g. "22.20")')
      .optional(),
    migrantWorker: z.object({
      fullName: z.string().min(2).max(150),
      birthPlace: z.string().min(2).max(100),
      birthDate: z.string().regex(DateIsoRegex, 'Use YYYY-MM-DD format'),
      gender: GenderSchema,
      motherMaidenName: z.string().min(2).max(150),
      kkNumber: z.string().regex(/^\d{16}$/, 'Indonesian KK number must be exactly 16 digits'),
      npwp: z
        .string()
        .regex(/^\d{15,16}$/, 'NPWP must be 15 or 16 digits')
        .nullable()
        .optional(),
      maritalStatus: MaritalStatusSchema,
      spouseNik: z
        .string()
        .regex(/^\d{16}$/, 'Spouse NIK must be exactly 16 digits')
        .nullable()
        .optional(),
      spouseName: z.string().min(2).max(150).nullable().optional(),
      phoneNumber: z.string().min(8).max(20),
      ktpAddress: z.string().min(5).max(1000),
      bp3miRecNumber: z.string().max(100).nullable().optional(),
      bp3miRecDate: z.string().regex(DateIsoRegex).nullable().optional(),
      bpjsTkNumber: z.string().max(30).nullable().optional(),
      p3miCompanyId: z.string().uuid(),
      placementContractNo: z.string().min(3).max(100),
      jobContractNo: z.string().min(3).max(100),
      destinationCountry: z
        .string()
        .length(2)
        .regex(/^[A-Z]{2}$/, 'Use ISO 3166-1 alpha-2 country code'),
      employerName: z.string().min(2).max(150),
      jobSector: JobSectorSchema,
      jobRole: z.string().min(2).max(100),
      contractDurationMonths: z.number().int().min(6).max(60),
      monthlySalaryForeign: z
        .string()
        .regex(Decimal18_2Regex, 'Must be a valid fixed-point decimal string'),
      salaryCurrency: z
        .string()
        .length(3)
        .regex(/^[A-Z]{3}$/, 'Use ISO 4217 currency code'),
      passportNumber: z.string().max(20).nullable().optional(),
      passportExpiryDate: z.string().regex(DateIsoRegex).nullable().optional(),
      visaNumber: z.string().max(50).nullable().optional(),
      emergencyContactName: z.string().min(2).max(150),
      emergencyContactRel: EmergencyRelationSchema,
      emergencyContactPhone: z.string().min(8).max(20),
    }),
  })
  .superRefine((data, ctx) => {
    if (data.migrantWorker.maritalStatus === 'MARRIED') {
      if (!data.migrantWorker.spouseNik) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['migrantWorker', 'spouseNik'],
          message: 'spouseNik is required when maritalStatus is MARRIED',
        });
      }
      if (!data.migrantWorker.spouseName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['migrantWorker', 'spouseName'],
          message: 'spouseName is required when maritalStatus is MARRIED',
        });
      }
    }
    if (data.requestedTenorMonths > data.migrantWorker.contractDurationMonths) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['requestedTenorMonths'],
        message: 'requestedTenorMonths cannot exceed employment contractDurationMonths',
      });
    }
  });
export type UpdateKurPmiApplicationInput = z.infer<typeof UpdateKurPmiApplicationSchema>;

// --- Direct Document & Cost Item Update ---
export const SingleDocumentIdParamSchema = z.object({
  docId: z.string().uuid(),
});

export const UpdateMigrantDocumentSchema = z.object({
  documentNumber: z.string().max(100).nullable().optional(),
  fileUrl: z.string().url(),
  mimeType: z.string().min(3).max(50),
  fileSizeBytes: z.number().int().positive().max(20 * 1024 * 1024),
  expiresAt: z.string().regex(DateIsoRegex).nullable().optional(),
});
export type UpdateMigrantDocumentInput = z.infer<typeof UpdateMigrantDocumentSchema>;

export const CostItemIdParamSchema = z.object({
  itemId: z.string().uuid(),
});

export const UpdateCostItemSchema = z.object({
  category: CostCategorySchema,
  description: z.string().min(2).max(255),
  amountIdr: z
    .string()
    .regex(Decimal18_2Regex, 'amountIdr must be a valid fixed-point decimal string'),
  isVerified: z.boolean(),
  receiptDocId: z.string().uuid().nullable().optional(),
});
export type UpdateCostItemInput = z.infer<typeof UpdateCostItemSchema>;
