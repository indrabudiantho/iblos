import type { Prisma, PrismaClient } from '../generated/prisma/client.js';
import type {
  CreateCostItemInput,
  CreateKurPmiApplicationInput,
  CreateP3miAgencyInput,
  UpdateCostItemInput,
  UpdateKurPmiApplicationInput,
  UpdateMigrantDocumentInput,
  UpdateP3miAgencyInput,
  UpsertMigrantDocumentInput,
  VerifyMigrantDocumentInput,
} from '../validators/kur-pmi.validator.js';

export class KurPmiRepository {
  constructor(private readonly db: PrismaClient) {}

  async listAgencies() {
    return this.db.p3miAgency.findMany({
      orderBy: { companyName: 'asc' },
    });
  }

  async findAgencyById(id: string) {
    return this.db.p3miAgency.findUnique({ where: { id } });
  }

  async createAgency(input: CreateP3miAgencyInput) {
    return this.db.p3miAgency.create({
      data: {
        licenseNumber: input.licenseNumber,
        companyName: input.companyName,
        isBlacklisted: input.isBlacklisted,
      },
    });
  }

  async updateAgency(id: string, input: UpdateP3miAgencyInput) {
    return this.db.p3miAgency.update({
      where: { id },
      data: {
        companyName: input.companyName,
        isBlacklisted: input.isBlacklisted,
      },
    });
  }

  async findProductVersionById(id: string) {
    return this.db.productVersion.findUnique({
      where: { id },
      include: {
        product: true,
        plafondTiers: true,
      },
    });
  }

  async listApplications() {
    return this.db.loanApplication.findMany({
      include: {
        productVersion: {
          include: {
            product: true,
            plafondTiers: true,
          },
        },
        migrantWorker: {
          include: {
            p3miAgency: true,
            documents: true,
            costItems: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findApplicationById(id: string) {
    return this.db.loanApplication.findUnique({
      where: { id },
      include: {
        productVersion: {
          include: {
            product: true,
            plafondTiers: true,
          },
        },
        migrantWorker: {
          include: {
            p3miAgency: true,
            documents: { orderBy: { documentType: 'asc' } },
            costItems: { orderBy: { createdAt: 'asc' } },
          },
        },
        statusLogs: { orderBy: { createdAt: 'asc' } },
      },
    });
  }

  async createDraftApplication(
    applicationNumber: string,
    input: CreateKurPmiApplicationInput,
    resolvedInterestRateAnnual: string,
    actorId: string,
  ) {
    const mw = input.migrantWorker;

    return this.db.$transaction(async (tx) => {
      const app = await tx.loanApplication.create({
        data: {
          applicationNumber,
          productVersionId: input.productVersionId,
          status: 'DRAFT',
          requestedLoanAmount: input.requestedLoanAmount,
          requestedTenorMonths: input.requestedTenorMonths,
          interestRateAnnual: resolvedInterestRateAnnual,
          migrantWorker: {
            create: {
              nik: mw.nik,
              fullName: mw.fullName,
              birthPlace: mw.birthPlace,
              birthDate: new Date(mw.birthDate),
              gender: mw.gender,
              motherMaidenName: mw.motherMaidenName,
              kkNumber: mw.kkNumber,
              npwp: mw.npwp ?? null,
              maritalStatus: mw.maritalStatus,
              spouseNik: mw.spouseNik ?? null,
              spouseName: mw.spouseName ?? null,
              phoneNumber: mw.phoneNumber,
              ktpAddress: mw.ktpAddress,
              siskop2miId: mw.siskop2miId,
              bp3miRecNumber: mw.bp3miRecNumber ?? null,
              bp3miRecDate: mw.bp3miRecDate ? new Date(mw.bp3miRecDate) : null,
              bpjsTkNumber: mw.bpjsTkNumber ?? null,
              p3miCompanyId: mw.p3miCompanyId,
              placementContractNo: mw.placementContractNo,
              jobContractNo: mw.jobContractNo,
              destinationCountry: mw.destinationCountry,
              employerName: mw.employerName,
              jobSector: mw.jobSector,
              jobRole: mw.jobRole,
              contractDurationMonths: mw.contractDurationMonths,
              monthlySalaryForeign: mw.monthlySalaryForeign,
              salaryCurrency: mw.salaryCurrency,
              passportNumber: mw.passportNumber ?? null,
              passportExpiryDate: mw.passportExpiryDate ? new Date(mw.passportExpiryDate) : null,
              visaNumber: mw.visaNumber ?? null,
              emergencyContactName: mw.emergencyContactName,
              emergencyContactRel: mw.emergencyContactRel,
              emergencyContactPhone: mw.emergencyContactPhone,
            },
          },
          statusLogs: {
            create: {
              fromStatus: null,
              toStatus: 'DRAFT',
              actorId,
              reason: 'Initial KUR PMI draft application created',
            },
          },
        },
        include: {
          migrantWorker: {
            include: {
              p3miAgency: true,
              documents: true,
              costItems: true,
            },
          },
          statusLogs: true,
        },
      });

      return app;
    });
  }

  async upsertDocument(migrantWorkerId: string, input: UpsertMigrantDocumentInput) {
    return this.db.migrantDocument.upsert({
      where: {
        migrantWorkerId_documentType: {
          migrantWorkerId,
          documentType: input.documentType,
        },
      },
      update: {
        documentNumber: input.documentNumber ?? null,
        fileUrl: input.fileUrl,
        mimeType: input.mimeType,
        fileSizeBytes: input.fileSizeBytes,
        ocrExtractedData: input.ocrExtractedData
          ? (input.ocrExtractedData as Prisma.InputJsonValue)
          : undefined,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
        verificationStatus: 'PENDING',
        rejectionReason: null,
        verifiedBy: null,
        verifiedAt: null,
      },
      create: {
        migrantWorkerId,
        documentType: input.documentType,
        documentNumber: input.documentNumber ?? null,
        fileUrl: input.fileUrl,
        mimeType: input.mimeType,
        fileSizeBytes: input.fileSizeBytes,
        ocrExtractedData: input.ocrExtractedData
          ? (input.ocrExtractedData as Prisma.InputJsonValue)
          : undefined,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
      },
    });
  }

  async verifyDocument(
    documentId: string,
    migrantWorkerId: string,
    input: VerifyMigrantDocumentInput,
    verifierId: string,
  ) {
    const existing = await this.db.migrantDocument.findFirst({
      where: { id: documentId, migrantWorkerId },
    });
    if (!existing) return null;

    return this.db.migrantDocument.update({
      where: { id: documentId },
      data: {
        verificationStatus: input.verificationStatus,
        rejectionReason: input.verificationStatus === 'REJECTED' ? (input.rejectionReason ?? null) : null,
        verifiedBy: verifierId,
        verifiedAt: new Date(),
      },
    });
  }

  async addCostItem(migrantWorkerId: string, input: CreateCostItemInput) {
    return this.db.placementCostItem.create({
      data: {
        migrantWorkerId,
        category: input.category,
        description: input.description,
        amountIdr: input.amountIdr,
        isVerified: input.isVerified,
        receiptDocId: input.receiptDocId ?? null,
      },
    });
  }

  async updateDraftApplication(
    id: string,
    input: UpdateKurPmiApplicationInput,
    resolvedInterestRateAnnual: string,
  ) {
    const mw = input.migrantWorker;
    return this.db.loanApplication.update({
      where: { id },
      data: {
        productVersionId: input.productVersionId,
        requestedLoanAmount: input.requestedLoanAmount,
        requestedTenorMonths: input.requestedTenorMonths,
        interestRateAnnual: resolvedInterestRateAnnual,
        migrantWorker: {
          update: {
            fullName: mw.fullName,
            birthPlace: mw.birthPlace,
            birthDate: new Date(mw.birthDate),
            gender: mw.gender,
            motherMaidenName: mw.motherMaidenName,
            kkNumber: mw.kkNumber,
            npwp: mw.npwp ?? null,
            maritalStatus: mw.maritalStatus,
            spouseNik: mw.spouseNik ?? null,
            spouseName: mw.spouseName ?? null,
            phoneNumber: mw.phoneNumber,
            ktpAddress: mw.ktpAddress,
            bp3miRecNumber: mw.bp3miRecNumber ?? null,
            bp3miRecDate: mw.bp3miRecDate ? new Date(mw.bp3miRecDate) : null,
            bpjsTkNumber: mw.bpjsTkNumber ?? null,
            p3miCompanyId: mw.p3miCompanyId,
            placementContractNo: mw.placementContractNo,
            jobContractNo: mw.jobContractNo,
            destinationCountry: mw.destinationCountry,
            employerName: mw.employerName,
            jobSector: mw.jobSector,
            jobRole: mw.jobRole,
            contractDurationMonths: mw.contractDurationMonths,
            monthlySalaryForeign: mw.monthlySalaryForeign,
            salaryCurrency: mw.salaryCurrency,
            passportNumber: mw.passportNumber ?? null,
            passportExpiryDate: mw.passportExpiryDate ? new Date(mw.passportExpiryDate) : null,
            visaNumber: mw.visaNumber ?? null,
            emergencyContactName: mw.emergencyContactName,
            emergencyContactRel: mw.emergencyContactRel,
            emergencyContactPhone: mw.emergencyContactPhone,
          },
        },
      },
      include: {
        migrantWorker: {
          include: {
            p3miAgency: true,
            documents: true,
            costItems: true,
          },
        },
      },
    });
  }

  async listAllDocuments() {
    return this.db.migrantDocument.findMany({
      include: {
        migrantWorker: {
          select: {
            id: true,
            fullName: true,
            siskop2miId: true,
            loanApplication: {
              select: { id: true, applicationNumber: true, status: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async updateDocumentById(docId: string, input: UpdateMigrantDocumentInput) {
    return this.db.migrantDocument.update({
      where: { id: docId },
      data: {
        documentNumber: input.documentNumber ?? null,
        fileUrl: input.fileUrl,
        mimeType: input.mimeType,
        fileSizeBytes: input.fileSizeBytes,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
      },
    });
  }

  async listAllCostItems() {
    return this.db.placementCostItem.findMany({
      include: {
        migrantWorker: {
          select: {
            id: true,
            fullName: true,
            siskop2miId: true,
            loanApplication: {
              select: { id: true, applicationNumber: true, status: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async updateCostItemById(itemId: string, input: UpdateCostItemInput) {
    return this.db.placementCostItem.update({
      where: { id: itemId },
      data: {
        category: input.category,
        description: input.description,
        amountIdr: input.amountIdr,
        isVerified: input.isVerified,
        receiptDocId: input.receiptDocId ?? null,
      },
    });
  }
}
