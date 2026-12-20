import type { FastifyReply } from 'fastify';
import { sumPlacementCostsIdr, type KurPmiService } from '../services/kur-pmi.service.js';
import type {
  CreateCostItemInput,
  CreateKurPmiApplicationInput,
  CreateP3miAgencyInput,
  SubmitApplicationInput,
  UpdateCostItemInput,
  UpdateKurPmiApplicationInput,
  UpdateMigrantDocumentInput,
  UpdateP3miAgencyInput,
  UpsertMigrantDocumentInput,
  VerifyMigrantDocumentInput,
} from '../validators/kur-pmi.validator.js';

export class KurPmiController {
  constructor(private readonly service: KurPmiService) {}

  async listAgencies(reply: FastifyReply) {
    const agencies = await this.service.listAgencies();
    return reply.send({ agencies });
  }

  async createAgency(body: CreateP3miAgencyInput, reply: FastifyReply) {
    const agency = await this.service.createAgency(body);
    return reply.code(201).send({ agency });
  }

  async updateAgency(id: string, body: UpdateP3miAgencyInput, reply: FastifyReply) {
    const agency = await this.service.updateAgency(id, body);
    return reply.send({ agency });
  }

  async updateApplication(
    id: string,
    body: UpdateKurPmiApplicationInput,
    reply: FastifyReply,
  ) {
    const updated = await this.service.updateDraftApplication(id, body);
    return reply.send({
      application: {
        id: updated.id,
        applicationNumber: updated.applicationNumber,
        productVersionId: updated.productVersionId,
        status: updated.status,
        requestedLoanAmount: updated.requestedLoanAmount.toFixed(2),
        requestedTenorMonths: updated.requestedTenorMonths,
        interestRateAnnual: updated.interestRateAnnual.toFixed(2),
      },
    });
  }

  async listAllDocuments(reply: FastifyReply) {
    const documents = await this.service.listAllDocuments();
    return reply.send({ documents });
  }

  async updateDocumentById(
    docId: string,
    body: UpdateMigrantDocumentInput,
    reply: FastifyReply,
  ) {
    const document = await this.service.updateDocumentById(docId, body);
    return reply.send({ document });
  }

  async listAllCostItems(reply: FastifyReply) {
    const items = await this.service.listAllCostItems();
    return reply.send({
      costItems: items.map((item) => ({
        ...item,
        amountIdr: item.amountIdr.toFixed(2),
      })),
    });
  }

  async updateCostItemById(
    itemId: string,
    body: UpdateCostItemInput,
    reply: FastifyReply,
  ) {
    const item = await this.service.updateCostItemById(itemId, body);
    return reply.send({
      costItem: {
        ...item,
        amountIdr: item.amountIdr.toFixed(2),
      },
    });
  }

  async listApplications(reply: FastifyReply) {
    const applications = await this.service.listApplications();
    return reply.send({
      applications: applications.map((app) => ({
        id: app.id,
        applicationNumber: app.applicationNumber,
        productVersionId: app.productVersionId,
        product: app.productVersion
          ? {
              id: app.productVersion.product.id,
              code: app.productVersion.product.code,
              name: app.productVersion.product.name,
              destinationCountry: app.productVersion.product.destinationCountry,
              versionNumber: app.productVersion.versionNumber,
              totalTenorMonths: app.productVersion.totalTenorMonths,
              gracePeriodMonths: app.productVersion.gracePeriodMonths,
              interestRateMonthly: app.productVersion.interestRateMonthly.toFixed(2),
              interestRateAnnual: app.productVersion.interestRateAnnual.toFixed(2),
              instalmentCurrency: app.productVersion.instalmentCurrency,
            }
          : null,
        status: app.status,
        requestedLoanAmount: app.requestedLoanAmount.toFixed(2),
        requestedTenorMonths: app.requestedTenorMonths,
        interestRateAnnual: app.interestRateAnnual.toFixed(2),
        migrantWorker: app.migrantWorker
          ? {
              id: app.migrantWorker.id,
              fullName: app.migrantWorker.fullName,
              siskop2miId: app.migrantWorker.siskop2miId,
              destinationCountry: app.migrantWorker.destinationCountry,
              jobSector: app.migrantWorker.jobSector,
              p3miCompanyName: app.migrantWorker.p3miAgency.companyName,
              documentCount: app.migrantWorker.documents.length,
              totalPlacementCostIdr: sumPlacementCostsIdr(
                app.migrantWorker.costItems.map((c) => c.amountIdr.toString()),
              ),
            }
          : null,
        createdAt: app.createdAt.toISOString(),
        updatedAt: app.updatedAt.toISOString(),
      })),
    });
  }

  async getApplication(id: string, reply: FastifyReply) {
    const app = await this.service.getApplicationById(id);
    const mw = app.migrantWorker;

    return reply.send({
      application: {
        id: app.id,
        applicationNumber: app.applicationNumber,
        productVersionId: app.productVersionId,
        product: app.productVersion
          ? {
              id: app.productVersion.product.id,
              code: app.productVersion.product.code,
              name: app.productVersion.product.name,
              destinationCountry: app.productVersion.product.destinationCountry,
              versionNumber: app.productVersion.versionNumber,
              totalTenorMonths: app.productVersion.totalTenorMonths,
              gracePeriodMonths: app.productVersion.gracePeriodMonths,
              interestRateMonthly: app.productVersion.interestRateMonthly.toFixed(2),
              interestRateAnnual: app.productVersion.interestRateAnnual.toFixed(2),
              instalmentCurrency: app.productVersion.instalmentCurrency,
            }
          : null,
        status: app.status,
        requestedLoanAmount: app.requestedLoanAmount.toFixed(2),
        requestedTenorMonths: app.requestedTenorMonths,
        interestRateAnnual: app.interestRateAnnual.toFixed(2),
        createdAt: app.createdAt.toISOString(),
        updatedAt: app.updatedAt.toISOString(),
        statusLogs: app.statusLogs,
        migrantWorker: mw
          ? {
              ...mw,
              monthlySalaryForeign: mw.monthlySalaryForeign.toFixed(2),
              costItems: mw.costItems.map((c) => ({
                ...c,
                amountIdr: c.amountIdr.toFixed(2),
              })),
              totalPlacementCostIdr: sumPlacementCostsIdr(
                mw.costItems.map((c) => c.amountIdr.toString()),
              ),
            }
          : null,
      },
    });
  }

  async createApplication(
    body: CreateKurPmiApplicationInput,
    actorId: string,
    reply: FastifyReply,
  ) {
    const created = await this.service.createDraftApplication(body, actorId);
    return reply.code(201).send({
      application: {
        id: created.id,
        applicationNumber: created.applicationNumber,
        productVersionId: created.productVersionId,
        status: created.status,
        requestedLoanAmount: created.requestedLoanAmount.toFixed(2),
        requestedTenorMonths: created.requestedTenorMonths,
        interestRateAnnual: created.interestRateAnnual.toFixed(2),
        migrantWorkerId: created.migrantWorker?.id ?? null,
      },
    });
  }

  async upsertDocument(
    applicationId: string,
    body: UpsertMigrantDocumentInput,
    reply: FastifyReply,
  ) {
    const doc = await this.service.upsertDocument(applicationId, body);
    return reply.code(200).send({ document: doc });
  }

  async verifyDocument(
    applicationId: string,
    docId: string,
    body: VerifyMigrantDocumentInput,
    verifierId: string,
    reply: FastifyReply,
  ) {
    const doc = await this.service.verifyDocument(applicationId, docId, body, verifierId);
    return reply.send({ document: doc });
  }

  async addCostItem(
    applicationId: string,
    body: CreateCostItemInput,
    reply: FastifyReply,
  ) {
    const item = await this.service.addCostItem(applicationId, body);
    return reply.code(201).send({
      costItem: {
        ...item,
        amountIdr: item.amountIdr.toFixed(2),
      },
    });
  }

  async submitApplication(
    applicationId: string,
    body: SubmitApplicationInput,
    actorId: string,
    reply: FastifyReply,
  ) {
    const result = await this.service.submitApplication(applicationId, actorId, body.remarks);
    return reply.send({
      application: {
        id: result.application.id,
        applicationNumber: result.application.applicationNumber,
        status: result.application.status,
      },
      totalPlacementCostIdr: result.totalPlacementCostIdr,
      queuedJobs: result.queuedJobs,
    });
  }
}
