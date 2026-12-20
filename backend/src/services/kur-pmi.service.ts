import { Decimal } from 'decimal.js';
import type { DocumentType } from '../generated/prisma/client.js';
import { notifyIbbptLoanCreated } from '../adapters/ibbpt-webhook.adapter.js';
import { ProblemDetailsError } from '../lib/problem-details.js';
import { logger } from '../lib/logger.js';
import { enqueueVerificationJobs } from '../queues/verification.queue.js';
import type { KurPmiRepository } from '../repositories/kur-pmi.repository.js';
import type { LoanStateMachineService } from './loan-state-machine.service.js';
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

/**
 * Regulatory ceiling for KUR PMI (Permenko Perekonomian): Rp 100,000,000.00
 */
export const KUR_PMI_MAX_PLAFOND_IDR = new Decimal('100000000.00');

export const MANDATORY_SUBMISSION_DOCUMENTS: readonly DocumentType[] = [
  'E_KTP',
  'KK',
  'PLACEMENT_CONTRACT',
  'JOB_CONTRACT',
];

/**
 * Pure financial helper using decimal.js (ROUND_HALF_UP) — zero JS floating-point math.
 */
export function sumPlacementCostsIdr(amounts: ReadonlyArray<string | Decimal>): string {
  const total = amounts.reduce<Decimal>(
    (acc, val) => acc.plus(new Decimal(val.toString())),
    new Decimal('0.00'),
  );
  return total.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

export function generateApplicationNumber(date: Date = new Date()): string {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const suffix = Math.floor(100000 + Math.random() * 900000);
  return `KURPMI-${yyyy}${mm}${dd}-${suffix}`;
}

export class KurPmiService {
  constructor(
    private readonly repository: KurPmiRepository,
    private readonly stateMachine: LoanStateMachineService,
  ) {}

  async listAgencies() {
    return this.repository.listAgencies();
  }

  async createAgency(input: CreateP3miAgencyInput) {
    return this.repository.createAgency(input);
  }

  async updateAgency(id: string, input: UpdateP3miAgencyInput) {
    const existing = await this.repository.findAgencyById(id);
    if (!existing) {
      throw new ProblemDetailsError(
        404,
        'P3MI Agency Not Found',
        `P3MI agency ${id} does not exist.`,
        'P3MI_NOT_FOUND',
      );
    }
    return this.repository.updateAgency(id, input);
  }

  private async validateAndResolveProductVersion(
    productVersionId: string,
    requestedLoanAmount: string,
    requestedTenorMonths: number,
    destinationCountry: string,
  ) {
    const pv = await this.repository.findProductVersionById(productVersionId);
    if (!pv) {
      throw new ProblemDetailsError(
        404,
        'Product Version Not Found',
        `Product version ${productVersionId} does not exist.`,
        'PRODUCT_VERSION_NOT_FOUND',
      );
    }

    if (!pv.product.isActive || pv.status !== 'ACTIVE') {
      throw new ProblemDetailsError(
        422,
        'Product Not Active',
        `Product ${pv.product.code} (v${pv.versionNumber}) is not active for origination (status: ${pv.status}).`,
        'PRODUCT_INACTIVE',
      );
    }

    if (destinationCountry.toUpperCase() !== pv.product.destinationCountry) {
      throw new ProblemDetailsError(
        422,
        'Destination Country Mismatch',
        `Product ${pv.product.code} is configured for destination ${pv.product.destinationCountry}, not ${destinationCountry}.`,
        'PRODUCT_COUNTRY_MISMATCH',
      );
    }

    if (requestedTenorMonths !== pv.totalTenorMonths) {
      throw new ProblemDetailsError(
        422,
        'Tenor Mismatch',
        `Product ${pv.product.code} requires a tenor of ${pv.totalTenorMonths} months (received ${requestedTenorMonths}).`,
        'PRODUCT_TENOR_MISMATCH',
      );
    }

    const requestedAmount = new Decimal(requestedLoanAmount);
    if (pv.plafondMode === 'FIXED_TIERS') {
      const matched = pv.plafondTiers.some((tier) =>
        new Decimal(tier.plafondAmount.toString()).equals(requestedAmount),
      );
      if (!matched) {
        const allowed = pv.plafondTiers
          .map((t) => new Decimal(t.plafondAmount.toString()).toFixed(2))
          .join(', ');
        throw new ProblemDetailsError(
          422,
          'Invalid Plafond Tier',
          `Product ${pv.product.code} only allows fixed plafond amounts: ${allowed} IDR.`,
          'PLAFOND_TIER_INVALID',
        );
      }
    } else {
      const min = new Decimal(pv.minPlafond.toString());
      const max = new Decimal(pv.maxPlafond.toString());
      if (requestedAmount.lt(min) || requestedAmount.gt(max)) {
        throw new ProblemDetailsError(
          422,
          'Plafond Limit Exceeded',
          `Product ${pv.product.code} plafond must be between ${min.toFixed(2)} and ${max.toFixed(2)} IDR.`,
          'PLAFOND_LIMIT_EXCEEDED',
        );
      }
    }

    return pv;
  }

  async updateDraftApplication(id: string, input: UpdateKurPmiApplicationInput) {
    const app = await this.getApplicationById(id);
    if (app.status !== 'DRAFT') {
      throw new ProblemDetailsError(
        409,
        'Application Not Editable',
        `Only DRAFT applications can be edited (current status: ${app.status}).`,
        'APPLICATION_NOT_EDITABLE',
      );
    }

    const productVersion = await this.validateAndResolveProductVersion(
      input.productVersionId,
      input.requestedLoanAmount,
      input.requestedTenorMonths,
      input.migrantWorker.destinationCountry,
    );

    const agency = await this.repository.findAgencyById(input.migrantWorker.p3miCompanyId);
    if (!agency) {
      throw new ProblemDetailsError(
        404,
        'P3MI Agency Not Found',
        `P3MI agency ${input.migrantWorker.p3miCompanyId} does not exist.`,
        'P3MI_NOT_FOUND',
      );
    }
    if (agency.isBlacklisted) {
      throw new ProblemDetailsError(
        422,
        'Blacklisted P3MI Agency',
        `P3MI agency ${agency.companyName} (${agency.licenseNumber}) is currently blacklisted.`,
        'P3MI_BLACKLISTED',
      );
    }

    return this.repository.updateDraftApplication(
      id,
      input,
      productVersion.interestRateAnnual.toFixed(2),
    );
  }

  async listAllDocuments() {
    return this.repository.listAllDocuments();
  }

  async updateDocumentById(docId: string, input: UpdateMigrantDocumentInput) {
    return this.repository.updateDocumentById(docId, input);
  }

  async listAllCostItems() {
    return this.repository.listAllCostItems();
  }

  async updateCostItemById(itemId: string, input: UpdateCostItemInput) {
    const itemAmount = new Decimal(input.amountIdr);
    if (itemAmount.lte(0)) {
      throw new ProblemDetailsError(
        422,
        'Invalid Cost Amount',
        'Placement cost item amountIdr must be greater than 0.00.',
        'INVALID_COST_AMOUNT',
      );
    }
    return this.repository.updateCostItemById(itemId, input);
  }

  async listApplications() {
    return this.repository.listApplications();
  }

  async getApplicationById(id: string) {
    const app = await this.repository.findApplicationById(id);
    if (!app) {
      throw new ProblemDetailsError(
        404,
        'Application Not Found',
        `KUR PMI application ${id} was not found.`,
        'APPLICATION_NOT_FOUND',
      );
    }
    return app;
  }

  async createDraftApplication(input: CreateKurPmiApplicationInput, actorId: string) {
    const productVersion = await this.validateAndResolveProductVersion(
      input.productVersionId,
      input.requestedLoanAmount,
      input.requestedTenorMonths,
      input.migrantWorker.destinationCountry,
    );

    const agency = await this.repository.findAgencyById(input.migrantWorker.p3miCompanyId);
    if (!agency) {
      throw new ProblemDetailsError(
        404,
        'P3MI Agency Not Found',
        `P3MI agency ${input.migrantWorker.p3miCompanyId} does not exist.`,
        'P3MI_NOT_FOUND',
      );
    }

    if (agency.isBlacklisted) {
      throw new ProblemDetailsError(
        422,
        'Blacklisted P3MI Agency',
        `P3MI agency ${agency.companyName} (${agency.licenseNumber}) is currently blacklisted.`,
        'P3MI_BLACKLISTED',
      );
    }

    const applicationNumber = generateApplicationNumber();
    const created = await this.repository.createDraftApplication(
      applicationNumber,
      input,
      productVersion.interestRateAnnual.toFixed(2),
      actorId,
    );

    try {
      await notifyIbbptLoanCreated({
        id: created.id,
        status: created.status,
      });
    } catch (err) {
      logger.warn(
        { loanApplicationId: created.id, err: err instanceof Error ? err.message : String(err) },
        'Failed to send IBBPT loan created webhook notification',
      );
    }

    return created;
  }

  async upsertDocument(applicationId: string, input: UpsertMigrantDocumentInput) {
    const app = await this.getApplicationById(applicationId);
    if (!app.migrantWorker) {
      throw new ProblemDetailsError(
        404,
        'CPMI Profile Missing',
        'No migrant worker profile is attached to this loan application.',
        'CPMI_PROFILE_MISSING',
      );
    }
    return this.repository.upsertDocument(app.migrantWorker.id, input);
  }

  async verifyDocument(
    applicationId: string,
    documentId: string,
    input: VerifyMigrantDocumentInput,
    verifierId: string,
  ) {
    const app = await this.getApplicationById(applicationId);
    if (!app.migrantWorker) {
      throw new ProblemDetailsError(
        404,
        'CPMI Profile Missing',
        'No migrant worker profile is attached to this loan application.',
        'CPMI_PROFILE_MISSING',
      );
    }

    const updated = await this.repository.verifyDocument(
      documentId,
      app.migrantWorker.id,
      input,
      verifierId,
    );
    if (!updated) {
      throw new ProblemDetailsError(
        404,
        'Document Not Found',
        `Document ${documentId} was not found for this application.`,
        'DOCUMENT_NOT_FOUND',
      );
    }
    return updated;
  }

  async addCostItem(applicationId: string, input: CreateCostItemInput) {
    const app = await this.getApplicationById(applicationId);
    if (!app.migrantWorker) {
      throw new ProblemDetailsError(
        404,
        'CPMI Profile Missing',
        'No migrant worker profile is attached to this loan application.',
        'CPMI_PROFILE_MISSING',
      );
    }

    const itemAmount = new Decimal(input.amountIdr);
    if (itemAmount.lte(0)) {
      throw new ProblemDetailsError(
        422,
        'Invalid Cost Amount',
        'Placement cost item amountIdr must be greater than 0.00.',
        'INVALID_COST_AMOUNT',
      );
    }

    return this.repository.addCostItem(app.migrantWorker.id, input);
  }

  async submitApplication(applicationId: string, actorId: string, remarks?: string) {
    const app = await this.getApplicationById(applicationId);
    const mw = app.migrantWorker;

    if (!mw) {
      throw new ProblemDetailsError(
        422,
        'Incomplete Application',
        'CPMI profile is required before submission.',
        'CPMI_PROFILE_MISSING',
      );
    }

    if (mw.p3miAgency.isBlacklisted) {
      throw new ProblemDetailsError(
        422,
        'Blacklisted P3MI Agency',
        `Submission blocked: P3MI agency ${mw.p3miAgency.companyName} is blacklisted.`,
        'P3MI_BLACKLISTED',
      );
    }

    // Check mandatory documents
    const uploadedTypes = new Set(mw.documents.map((d) => d.documentType));
    const missingDocs = MANDATORY_SUBMISSION_DOCUMENTS.filter((doc) => !uploadedTypes.has(doc));
    if (missingDocs.length > 0) {
      throw new ProblemDetailsError(
        422,
        'Incomplete Document Set',
        `Missing mandatory documents for submission: ${missingDocs.join(', ')}.`,
        'MISSING_MANDATORY_DOCUMENTS',
        undefined,
        missingDocs.map((doc) => ({
          field: 'documents',
          message: `Required document ${doc} has not been uploaded.`,
          code: 'REQUIRED_DOCUMENT_MISSING',
        })),
      );
    }

    // Validate placement cost structure via decimal.js
    const totalPlacementCost = new Decimal(
      sumPlacementCostsIdr(mw.costItems.map((c) => c.amountIdr.toString())),
    );
    const requestedAmount = new Decimal(app.requestedLoanAmount.toString());

    if (totalPlacementCost.gt(0) && requestedAmount.gt(totalPlacementCost)) {
      throw new ProblemDetailsError(
        422,
        'Requested Loan Exceeds Placement Cost',
        `Requested loan (${requestedAmount.toFixed(2)} IDR) cannot exceed total placement cost (${totalPlacementCost.toFixed(2)} IDR).`,
        'LOAN_EXCEEDS_COST_STRUCTURE',
      );
    }

    // Atomic state transitions via single mutation entry point
    await this.stateMachine.transition({
      loanApplicationId: app.id,
      toStatus: 'SUBMITTED',
      actorId,
      reason: remarks ?? 'Submitted by back-office user after completeness check',
    });

    const underReview = await this.stateMachine.transition({
      loanApplicationId: app.id,
      toStatus: 'UNDER_REVIEW_SLIK',
      actorId,
      reason: 'Dispatched asynchronous SLIK OJK and SISKOP2MI verification jobs',
    });

    let queuedJobs: { slikJobId: string; siskop2miJobId: string } | null = null;
    try {
      queuedJobs = await enqueueVerificationJobs({
        loanApplicationId: app.id,
        migrantWorkerId: mw.id,
        applicationNumber: app.applicationNumber,
        siskop2miId: mw.siskop2miId,
      });
    } catch (err) {
      logger.warn(
        { loanApplicationId: app.id, err: err instanceof Error ? err.message : String(err) },
        'Failed to enqueue BullMQ verification jobs (Redis may be unreachable)',
      );
    }

    return {
      application: underReview,
      totalPlacementCostIdr: totalPlacementCost.toFixed(2),
      queuedJobs,
    };
  }
}
