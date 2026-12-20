import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Prisma } from '../generated/prisma/client.js';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requirePermission } from '../middleware/auth.middleware.js';

const ProductListQuerySchema = z.object({
  activeOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

const ProductIdParamSchema = z.object({
  id: z.string().uuid(),
});

type ProductVersionWithTiers = Prisma.ProductVersionGetPayload<{
  include: { plafondTiers: true };
}>;

export function serializeProductVersion(v: ProductVersionWithTiers) {
  return {
    id: v.id,
    productId: v.productId,
    versionNumber: v.versionNumber,
    status: v.status,
    effectiveFrom: v.effectiveFrom.toISOString(),
    effectiveTo: v.effectiveTo ? v.effectiveTo.toISOString() : null,
    plafondMode: v.plafondMode,
    minPlafond: v.minPlafond.toFixed(2),
    maxPlafond: v.maxPlafond.toFixed(2),
    referencePlafond: v.referencePlafond ? v.referencePlafond.toFixed(2) : null,
    totalTenorMonths: v.totalTenorMonths,
    gracePeriodMonths: v.gracePeriodMonths,
    principalInstalments: v.principalInstalments,
    interestMethod: v.interestMethod,
    interestRateMonthly: v.interestRateMonthly.toFixed(2),
    interestRateAnnual: v.interestRateAnnual.toFixed(2),
    adminFeePct: v.adminFeePct.toFixed(2),
    provisiAmount: v.provisiAmount.toFixed(2),
    insurancePricingMode: v.insurancePricingMode,
    insuranceFlatAmount: v.insuranceFlatAmount.toFixed(2),
    instalmentCurrency: v.instalmentCurrency,
    settlementCurrency: v.settlementCurrency,
    requiresFxConvert: v.requiresFxConvert,
    guaranteeType: v.guaranteeType,
    guaranteeCoveragePct: v.guaranteeCoveragePct.toFixed(2),
    avalisTriggerDpd: v.avalisTriggerDpd,
    partnerCollectionFeeIdr: v.partnerCollectionFeeIdr.toFixed(2),
    partnerCollectionPayee: v.partnerCollectionPayee,
    latePenaltyDailyPct: v.latePenaltyDailyPct ? v.latePenaltyDailyPct.toFixed(2) : null,
    latePenaltyMonthlyPct: v.latePenaltyMonthlyPct ? v.latePenaltyMonthlyPct.toFixed(2) : null,
    latePenaltyPolicyRef: v.latePenaltyPolicyRef,
    approvedById: v.approvedById,
    approvedAt: v.approvedAt ? v.approvedAt.toISOString() : null,
    complianceRemarks: v.complianceRemarks,
    plafondTiers: v.plafondTiers
      .slice()
      .sort((a, b) => a.plafondAmount.comparedTo(b.plafondAmount))
      .map((t) => ({
        id: t.id,
        plafondAmount: t.plafondAmount.toFixed(2),
        cashbackAmount: t.cashbackAmount.toFixed(2),
      })),
  };
}

export async function productRoutes(app: FastifyInstance): Promise<void> {
  // List products with versioned parameter history
  app.get(
    '/api/products',
    { preHandler: [requireAuth, requirePermission('product:read')] },
    async (request, reply) => {
      const query = ProductListQuerySchema.safeParse(request.query);
      if (!query.success) {
        return reply.code(400).send({ error: 'VALIDATION_ERROR', details: query.error.flatten() });
      }

      const activeOnly = query.data.activeOnly;
      const products = await prisma.product.findMany({
        where: activeOnly ? { isActive: true } : undefined,
        include: {
          versions: {
            include: { plafondTiers: true },
            orderBy: { versionNumber: 'desc' },
          },
        },
        orderBy: [{ destinationCountry: 'asc' }, { code: 'asc' }],
      });

      const serialized = products
        .map((p) => {
          const versions = p.versions.map(serializeProductVersion);
          const activeVersion = versions.find((v) => v.status === 'ACTIVE') ?? null;
          const latestVersion = versions[0] ?? null;
          return {
            id: p.id,
            tenantId: p.tenantId,
            code: p.code,
            name: p.name,
            destinationCountry: p.destinationCountry,
            isActive: p.isActive,
            activeVersion,
            latestVersion,
            versions,
          };
        })
        .filter((p) => (!activeOnly ? true : p.activeVersion !== null));

      return reply.send({ products: serialized });
    },
  );

  // Get single product with all versions
  app.get(
    '/api/products/:id',
    { preHandler: [requireAuth, requirePermission('product:read')] },
    async (request, reply) => {
      const params = ProductIdParamSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send({ error: 'VALIDATION_ERROR', details: params.error.flatten() });
      }

      const product = await prisma.product.findUnique({
        where: { id: params.data.id },
        include: {
          versions: {
            include: { plafondTiers: true },
            orderBy: { versionNumber: 'desc' },
          },
        },
      });

      if (!product) {
        return reply.code(404).send({ error: 'PRODUCT_NOT_FOUND', message: 'Product not found.' });
      }

      const versions = product.versions.map(serializeProductVersion);
      return reply.send({
        product: {
          id: product.id,
          tenantId: product.tenantId,
          code: product.code,
          name: product.name,
          destinationCountry: product.destinationCountry,
          isActive: product.isActive,
          activeVersion: versions.find((v) => v.status === 'ACTIVE') ?? null,
          latestVersion: versions[0] ?? null,
          versions,
        },
      });
    },
  );
}
