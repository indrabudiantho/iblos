import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requirePermission } from '../middleware/auth.middleware.js';
import { KurPmiRepository } from '../repositories/kur-pmi.repository.js';
import { LoanStateMachineService } from '../services/loan-state-machine.service.js';
import { KurPmiService } from '../services/kur-pmi.service.js';
import { KurPmiController } from '../controllers/kur-pmi.controller.js';
import {
  CostItemIdParamSchema,
  CreateCostItemSchema,
  CreateKurPmiApplicationSchema,
  CreateP3miAgencySchema,
  DocumentIdParamSchema,
  LoanApplicationIdParamSchema,
  P3miAgencyIdParamSchema,
  SingleDocumentIdParamSchema,
  SubmitApplicationSchema,
  UpdateCostItemSchema,
  UpdateKurPmiApplicationSchema,
  UpdateMigrantDocumentSchema,
  UpdateP3miAgencySchema,
  UpsertMigrantDocumentSchema,
  VerifyMigrantDocumentSchema,
} from '../validators/kur-pmi.validator.js';

export async function kurPmiRoutes(app: FastifyInstance): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const repository = new KurPmiRepository(prisma);
  const stateMachine = new LoanStateMachineService(prisma);
  const service = new KurPmiService(repository, stateMachine);
  const controller = new KurPmiController(service);

  typedApp.get(
    '/api/kur-pmi/agencies',
    {
      preHandler: [requireAuth, requirePermission('batch_application:read')],
    },
    async (_request, reply) => controller.listAgencies(reply),
  );

  typedApp.post(
    '/api/kur-pmi/agencies',
    {
      preHandler: [requireAuth, requirePermission('batch_application:create')],
      schema: {
        body: CreateP3miAgencySchema,
      },
    },
    async (request, reply) => controller.createAgency(request.body, reply),
  );

  typedApp.patch(
    '/api/kur-pmi/agencies/:id',
    {
      preHandler: [requireAuth, requirePermission('batch_application:create')],
      schema: {
        params: P3miAgencyIdParamSchema,
        body: UpdateP3miAgencySchema,
      },
    },
    async (request, reply) => controller.updateAgency(request.params.id, request.body, reply),
  );

  typedApp.get(
    '/api/kur-pmi/documents',
    {
      preHandler: [requireAuth, requirePermission('batch_application:read')],
    },
    async (_request, reply) => controller.listAllDocuments(reply),
  );

  typedApp.patch(
    '/api/kur-pmi/documents/:docId',
    {
      preHandler: [requireAuth, requirePermission('batch_application:create')],
      schema: {
        params: SingleDocumentIdParamSchema,
        body: UpdateMigrantDocumentSchema,
      },
    },
    async (request, reply) =>
      controller.updateDocumentById(request.params.docId, request.body, reply),
  );

  typedApp.get(
    '/api/kur-pmi/cost-items',
    {
      preHandler: [requireAuth, requirePermission('batch_application:read')],
    },
    async (_request, reply) => controller.listAllCostItems(reply),
  );

  typedApp.patch(
    '/api/kur-pmi/cost-items/:itemId',
    {
      preHandler: [requireAuth, requirePermission('batch_application:create')],
      schema: {
        params: CostItemIdParamSchema,
        body: UpdateCostItemSchema,
      },
    },
    async (request, reply) =>
      controller.updateCostItemById(request.params.itemId, request.body, reply),
  );

  typedApp.patch(
    '/api/kur-pmi/applications/:id',
    {
      preHandler: [requireAuth, requirePermission('batch_application:create')],
      schema: {
        params: LoanApplicationIdParamSchema,
        body: UpdateKurPmiApplicationSchema,
      },
    },
    async (request, reply) =>
      controller.updateApplication(request.params.id, request.body, reply),
  );

  typedApp.get(
    '/api/kur-pmi/applications',
    {
      preHandler: [requireAuth, requirePermission('batch_application:read')],
    },
    async (_request, reply) => controller.listApplications(reply),
  );

  typedApp.get(
    '/api/kur-pmi/applications/:id',
    {
      preHandler: [requireAuth, requirePermission('batch_application:read')],
      schema: {
        params: LoanApplicationIdParamSchema,
      },
    },
    async (request, reply) => controller.getApplication(request.params.id, reply),
  );

  typedApp.post(
    '/api/kur-pmi/applications',
    {
      preHandler: [requireAuth, requirePermission('batch_application:create')],
      schema: {
        body: CreateKurPmiApplicationSchema,
      },
    },
    async (request, reply) =>
      controller.createApplication(request.body, request.authContext!.userId, reply),
  );

  typedApp.put(
    '/api/kur-pmi/applications/:id/documents',
    {
      preHandler: [requireAuth, requirePermission('batch_application:create')],
      schema: {
        params: LoanApplicationIdParamSchema,
        body: UpsertMigrantDocumentSchema,
      },
    },
    async (request, reply) =>
      controller.upsertDocument(request.params.id, request.body, reply),
  );

  typedApp.patch(
    '/api/kur-pmi/applications/:id/documents/:docId/verify',
    {
      preHandler: [requireAuth, requirePermission('verification_rac:execute')],
      schema: {
        params: DocumentIdParamSchema,
        body: VerifyMigrantDocumentSchema,
      },
    },
    async (request, reply) =>
      controller.verifyDocument(
        request.params.id,
        request.params.docId,
        request.body,
        request.authContext!.userId,
        reply,
      ),
  );

  typedApp.post(
    '/api/kur-pmi/applications/:id/cost-items',
    {
      preHandler: [requireAuth, requirePermission('batch_application:create')],
      schema: {
        params: LoanApplicationIdParamSchema,
        body: CreateCostItemSchema,
      },
    },
    async (request, reply) => controller.addCostItem(request.params.id, request.body, reply),
  );

  typedApp.post(
    '/api/kur-pmi/applications/:id/submit',
    {
      preHandler: [requireAuth, requirePermission('verification_rac:execute')],
      schema: {
        params: LoanApplicationIdParamSchema,
        body: SubmitApplicationSchema,
      },
    },
    async (request, reply) =>
      controller.submitApplication(
        request.params.id,
        request.body,
        request.authContext!.userId,
        reply,
      ),
  );
}
