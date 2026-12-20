import { Decimal } from 'decimal.js';
import type {
  AmortizationScheduleRow,
  SimulateInstallmentSummary,
} from '@iblos/shared';

export interface FlatScheduleInput {
  plafond: string;
  flatRateMonthlyPct: string;
  flatRateAnnualPct: string;
  totalTenorMonths: number;
  gracePeriodMonths: number;
  principalInstalments: number;
  adminFeePct: string;
  provisiAmount: string;
  cashbackAmount?: string;
  partnerCollectionFeeMonthly?: string;
  instalmentCurrency: string;
  requiresFxConvert: boolean;
  akadDate: string; // YYYY-MM-DD
}

export interface FlatScheduleResult {
  summary: SimulateInstallmentSummary;
  schedule: AmortizationScheduleRow[];
}

/**
 * Adds k months to an ISO YYYY-MM-DD date, clamping to the last day of the target month
 * when the original day does not exist (Section 8 RIPLAY due-date rule).
 */
export function addMonthsSameDayOrLastDay(isoDate: string, monthsToAdd: number): string {
  const [yearStr, monthStr, dayStr] = isoDate.split('-');
  const startYear = Number(yearStr);
  const startMonth = Number(monthStr); // 1..12
  const startDay = Number(dayStr);

  const totalMonths = startYear * 12 + (startMonth - 1) + monthsToAdd;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1; // 1..12
  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  const clampedDay = Math.min(startDay, lastDayOfTargetMonth);

  const yyyy = String(targetYear).padStart(4, '0');
  const mm = String(targetMonth).padStart(2, '0');
  const dd = String(clampedDay).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Pure decimal.js IRR solver (bisection) to compute declining-balance effective monthly rate
 * for RIPLAY disclosure & OJK reporting (Section 7).
 */
export function computeEffectiveMonthlyRate(
  principal: Decimal,
  cashFlows: readonly Decimal[],
): Decimal {
  const zero = new Decimal(0);
  const totalInflow = cashFlows.reduce((acc, cf) => acc.plus(cf), zero);
  if (principal.lte(zero) || totalInflow.lte(principal)) {
    return zero;
  }

  let low = new Decimal(0);
  let high = new Decimal(1);

  const npv = (rate: Decimal): Decimal => {
    const onePlusR = rate.plus(1);
    let discount = onePlusR;
    let pv = zero;
    for (let i = 0; i < cashFlows.length; i++) {
      pv = pv.plus(cashFlows[i]!.div(discount));
      discount = discount.times(onePlusR);
    }
    return pv.minus(principal);
  };

  while (npv(high).gt(zero) && high.lt(100)) {
    high = high.times(2);
  }

  for (let iter = 0; iter < 80; iter++) {
    const mid = low.plus(high).div(2);
    if (npv(mid).gt(zero)) {
      low = mid;
    } else {
      high = mid;
    }
  }

  return low.plus(high).div(2);
}

/**
 * Generates an exact flat-rate PDL amortization schedule implementing Sections 7 & 8:
 * - Zero JS floating-point arithmetic (100% decimal.js)
 * - Monthly interest rounded once to nearest rupiah and held constant (CR-01, Rule 3)
 * - Monthly principal floored to rupiah, with rounding remainder pushed into final month
 *   so closing outstanding === 0.00 exactly (CR-04, Rule 1 & 2)
 * - Interest charged for all n months including grace period g (CR-02, CR-03, CR-06)
 */
export function generateFlatRateSchedule(input: FlatScheduleInput): FlatScheduleResult {
  const P = new Decimal(input.plafond);
  const rPct = new Decimal(input.flatRateMonthlyPct);
  const r = rPct.div(100);
  const n = input.totalTenorMonths;
  const g = input.gracePeriodMonths;
  const m = input.principalInstalments;

  if (P.lte(0)) {
    throw new Error('Plafond must be greater than zero.');
  }
  if (m <= 0 || g < 0 || g + m !== n) {
    throw new Error('Invalid tenor configuration: gracePeriodMonths + principalInstalments must equal totalTenorMonths.');
  }

  // CR-01 & Rule 3: round monthly interest once to nearest rupiah
  const monthlyInterest = P.times(r).toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  // CR-02 & CR-03: grace period instalment and hold
  const gracePeriodInstalment = g > 0 ? monthlyInterest : new Decimal(0);
  const gracePeriodHold = monthlyInterest.times(g);

  // CR-04 & Section 8: floor(P / m) and push remainder into final instalment
  const basePrincipal = P.div(m).toDecimalPlaces(0, Decimal.ROUND_FLOOR);
  const remainder = P.minus(basePrincipal.times(m));
  const finalMonthPrincipal = basePrincipal.plus(remainder);

  // CR-05: normal instalment
  const normalInstalment = basePrincipal.plus(monthlyInterest);
  const finalMonthInstalment = finalMonthPrincipal.plus(monthlyInterest);

  // CR-06 & CR-07: totals
  const totalInterest = monthlyInterest.times(n);
  const totalRepayment = P.plus(totalInterest);

  // CR-08: admin fee & disbursement breakdown
  const adminFeePct = new Decimal(input.adminFeePct);
  const adminFee = P.times(adminFeePct.div(100)).toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  const provisiAmount = new Decimal(input.provisiAmount || '0.00').toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const cashbackAmount = new Decimal(input.cashbackAmount || '0.00').toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const partnerCollectionFeeMonthly = new Decimal(
    input.partnerCollectionFeeMonthly || '0.00',
  ).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const netDisbursementEstimate = P.minus(adminFee).minus(provisiAmount).minus(gracePeriodHold);

  const schedule: AmortizationScheduleRow[] = [];
  const cashFlows: Decimal[] = [];
  let runningOs = P;
  let sumPrincipal = new Decimal(0);

  for (let k = 1; k <= n; k++) {
    const isGracePeriod = k <= g;
    let rowPrincipal: Decimal;
    if (isGracePeriod) {
      rowPrincipal = new Decimal(0);
    } else if (k === n) {
      rowPrincipal = finalMonthPrincipal;
    } else {
      rowPrincipal = basePrincipal;
    }

    const rowTotal = rowPrincipal.plus(monthlyInterest);
    runningOs = runningOs.minus(rowPrincipal);
    sumPrincipal = sumPrincipal.plus(rowPrincipal);
    cashFlows.push(rowTotal);

    schedule.push({
      month: k,
      dueDate: addMonthsSameDayOrLastDay(input.akadDate, k),
      isGracePeriod,
      principal: rowPrincipal.toFixed(2),
      interest: monthlyInterest.toFixed(2),
      instalment: rowTotal.toFixed(2),
      outstanding: runningOs.toFixed(2),
    });
  }

  // Compute declining-balance effective rate for RIPLAY / OJK disclosure (6 decimal places per Rule 4)
  const effectiveMonthly = computeEffectiveMonthlyRate(P, cashFlows);
  const effectiveRateMonthlyPct = effectiveMonthly
    .times(100)
    .toDecimalPlaces(6, Decimal.ROUND_HALF_UP)
    .toFixed(6);
  const effectiveRateAnnualNominalPct = effectiveMonthly
    .times(12)
    .times(100)
    .toDecimalPlaces(6, Decimal.ROUND_HALF_UP)
    .toFixed(6);
  const effectiveRateAnnualCompoundedPct = effectiveMonthly
    .plus(1)
    .pow(12)
    .minus(1)
    .times(100)
    .toDecimalPlaces(6, Decimal.ROUND_HALF_UP)
    .toFixed(6);

  return {
    summary: {
      plafond: P.toFixed(2),
      totalTenorMonths: n,
      gracePeriodMonths: g,
      principalInstalments: m,
      flatRateMonthlyPct: rPct.toFixed(6),
      flatRateAnnualPct: new Decimal(input.flatRateAnnualPct).toFixed(6),
      effectiveRateMonthlyPct,
      effectiveRateAnnualNominalPct,
      effectiveRateAnnualCompoundedPct,
      monthlyInterest: monthlyInterest.toFixed(2),
      gracePeriodInstalment: gracePeriodInstalment.toFixed(2),
      gracePeriodHold: gracePeriodHold.toFixed(2),
      monthlyPrincipal: basePrincipal.toFixed(2),
      finalMonthPrincipal: finalMonthPrincipal.toFixed(2),
      principalRemainder: remainder.toFixed(2),
      normalInstalment: normalInstalment.toFixed(2),
      finalMonthInstalment: finalMonthInstalment.toFixed(2),
      totalPrincipal: sumPrincipal.toFixed(2),
      totalInterest: totalInterest.toFixed(2),
      totalRepayment: totalRepayment.toFixed(2),
      adminFeePct: adminFeePct.toFixed(6),
      adminFee: adminFee.toFixed(2),
      provisiAmount: provisiAmount.toFixed(2),
      cashbackAmount: cashbackAmount.toFixed(2),
      partnerCollectionFeeMonthly: partnerCollectionFeeMonthly.toFixed(2),
      netDisbursementEstimate: netDisbursementEstimate.toFixed(2),
      instalmentCurrency: input.instalmentCurrency,
      requiresFxConvert: input.requiresFxConvert,
    },
    schedule,
  };
}
