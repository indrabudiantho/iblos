import type { FastifyInstance } from 'fastify';
import { Decimal } from 'decimal.js';
import { SimulateInstallmentRequestSchema } from '@iblos/shared';
import { prisma } from '../lib/prisma.js';
import { ProblemDetailsError } from '../lib/problem-details.js';
import { requireAuth, requirePermission } from '../middleware/auth.middleware.js';
import { generateFlatRateSchedule } from '../services/amortization.service.js';

function todayJakartaIso(): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date());
}

export async function simulationRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    '/api/simulations/installments',
    { preHandler: [requireAuth, requirePermission('product:read')] },
    async (request, reply) => {
      const parsed = SimulateInstallmentRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      }

      const { productVersionId, plafond, akadDate } = parsed.data;
      const pv = await prisma.productVersion.findUnique({
        where: { id: productVersionId },
        include: {
          product: true,
          plafondTiers: true,
        },
      });

      if (!pv) {
        throw new ProblemDetailsError(
          404,
          'Product Version Not Found',
          `Product version ${productVersionId} does not exist.`,
          'PRODUCT_VERSION_NOT_FOUND',
        );
      }

      const requestedAmount = new Decimal(plafond);
      let matchedCashback = '0.00';

      if (pv.plafondMode === 'FIXED_TIERS') {
        const matchedTier = pv.plafondTiers.find((t) =>
          new Decimal(t.plafondAmount.toString()).equals(requestedAmount),
        );
        if (!matchedTier) {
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
        matchedCashback = matchedTier.cashbackAmount.toFixed(2);
      } else {
        const min = new Decimal(pv.minPlafond.toString());
        const max = new Decimal(pv.maxPlafond.toString());
        if (requestedAmount.lt(min) || requestedAmount.gt(max)) {
          throw new ProblemDetailsError(
            422,
            'Plafond Out of Range',
            `Product ${pv.product.code} plafond must be between ${min.toFixed(2)} and ${max.toFixed(2)} IDR.`,
            'PLAFOND_OUT_OF_RANGE',
          );
        }
      }

      const effectiveAkadDate = akadDate ?? todayJakartaIso();
      const result = generateFlatRateSchedule({
        plafond: requestedAmount.toFixed(2),
        flatRateMonthlyPct: pv.interestRateMonthly.toString(),
        flatRateAnnualPct: pv.interestRateAnnual.toString(),
        totalTenorMonths: pv.totalTenorMonths,
        gracePeriodMonths: pv.gracePeriodMonths,
        principalInstalments: pv.principalInstalments,
        adminFeePct: pv.adminFeePct.toString(),
        provisiAmount: pv.provisiAmount.toFixed(2),
        cashbackAmount: matchedCashback,
        partnerCollectionFeeMonthly: pv.partnerCollectionFeeIdr.toFixed(2),
        instalmentCurrency: pv.instalmentCurrency,
        requiresFxConvert: pv.requiresFxConvert,
        akadDate: effectiveAkadDate,
      });

      return reply.send({
        product: {
          id: pv.product.id,
          code: pv.product.code,
          name: pv.product.name,
          destinationCountry: pv.product.destinationCountry,
          versionId: pv.id,
          versionNumber: pv.versionNumber,
          status: pv.status,
        },
        akadDate: effectiveAkadDate,
        summary: result.summary,
        schedule: result.schedule,
      });
    },
  );
}
