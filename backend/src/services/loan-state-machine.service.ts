import type { LoanApplicationStatus, PrismaClient } from '../generated/prisma/client.js';
import { ProblemDetailsError } from '../lib/problem-details.js';

const ALLOWED_TRANSITIONS: Record<LoanApplicationStatus, readonly LoanApplicationStatus[]> = {
  DRAFT: ['SUBMITTED'],
  SUBMITTED: ['UNDER_REVIEW_SLIK', 'RAC_REJECTED'],
  UNDER_REVIEW_SLIK: ['RAC_APPROVED', 'RAC_REJECTED'],
  RAC_APPROVED: ['DISBURSED', 'RAC_REJECTED'],
  RAC_REJECTED: [],
  DISBURSED: [],
};

export function isAllowedLoanTransition(
  from: LoanApplicationStatus,
  to: LoanApplicationStatus,
): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

/**
 * Single Mutation Entry Point for loan_applications.status (.antigravity/rules.md):
 * Validates directed edges and inserts an immutable audit row into application_status_logs
 * within the same prisma.$transaction.
 */
export class LoanStateMachineService {
  constructor(private readonly db: PrismaClient) {}

  async transition(params: {
    loanApplicationId: string;
    toStatus: LoanApplicationStatus;
    actorId: string | null;
    reason?: string;
  }) {
    const { loanApplicationId, toStatus, actorId, reason } = params;

    return this.db.$transaction(async (tx) => {
      const current = await tx.loanApplication.findUnique({
        where: { id: loanApplicationId },
        select: { id: true, status: true },
      });

      if (!current) {
        throw new ProblemDetailsError(
          404,
          'Application Not Found',
          `Loan application ${loanApplicationId} does not exist.`,
          'APPLICATION_NOT_FOUND',
        );
      }

      if (!isAllowedLoanTransition(current.status, toStatus)) {
        throw new ProblemDetailsError(
          409,
          'Invalid State Transition',
          `Cannot transition loan application from ${current.status} to ${toStatus}.`,
          'INVALID_STATE_TRANSITION',
        );
      }

      const updated = await tx.loanApplication.update({
        where: { id: loanApplicationId },
        data: { status: toStatus },
      });

      await tx.applicationStatusLog.create({
        data: {
          loanApplicationId,
          fromStatus: current.status,
          toStatus,
          actorId,
          reason: reason ?? null,
        },
      });

      return updated;
    });
  }
}
