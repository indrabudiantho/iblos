import { describe, expect, it } from 'vitest';
import {
  addMonthsSameDayOrLastDay,
  generateFlatRateSchedule,
} from '../src/services/amortization.service.js';

describe('PDL Flat-Rate Amortization Engine (Sections 7 & 8)', () => {
  it('reproduces PDL Japan 12M worked example (Rp 45,000,000 @ 1.85%/mo, 3M grace)', () => {
    const res = generateFlatRateSchedule({
      plafond: '45000000.00',
      flatRateMonthlyPct: '1.85',
      flatRateAnnualPct: '22.20',
      totalTenorMonths: 12,
      gracePeriodMonths: 3,
      principalInstalments: 9,
      adminFeePct: '2.00',
      provisiAmount: '900000.00',
      instalmentCurrency: 'IDR',
      requiresFxConvert: false,
      akadDate: '2026-11-25',
    });

    expect(res.summary.monthlyInterest).toBe('832500.00');
    expect(res.summary.gracePeriodInstalment).toBe('832500.00');
    expect(res.summary.gracePeriodHold).toBe('2497500.00');
    expect(res.summary.monthlyPrincipal).toBe('5000000.00');
    expect(res.summary.principalRemainder).toBe('0.00');
    expect(res.summary.normalInstalment).toBe('5832500.00');
    expect(res.summary.totalInterest).toBe('9990000.00');
    expect(res.summary.totalRepayment).toBe('54990000.00');
    expect(res.summary.adminFee).toBe('900000.00');

    expect(res.schedule).toHaveLength(12);
    // Months 1..3 grace period
    expect(res.schedule[0]).toMatchObject({
      month: 1,
      dueDate: '2026-12-25',
      isGracePeriod: true,
      principal: '0.00',
      interest: '832500.00',
      instalment: '832500.00',
      outstanding: '45000000.00',
    });
    expect(res.schedule[2]!.outstanding).toBe('45000000.00');
    // Month 4 first principal repayment
    expect(res.schedule[3]).toMatchObject({
      month: 4,
      isGracePeriod: false,
      principal: '5000000.00',
      interest: '832500.00',
      instalment: '5832500.00',
      outstanding: '40000000.00',
    });
    // Month 12 closes at exact zero
    expect(res.schedule[11]!.outstanding).toBe('0.00');
    // Effective annual rate disclosure is > 31% nominal / > 37% compounded on declining-balance basis
    expect(Number(res.summary.effectiveRateAnnualNominalPct)).toBeGreaterThan(31);
    expect(Number(res.summary.effectiveRateAnnualCompoundedPct)).toBeGreaterThan(37);
  });

  it('reproduces PDL Japan 18M worked example (Rp 45,000,000 @ 1.85%/mo, 3M grace)', () => {
    const res = generateFlatRateSchedule({
      plafond: '45000000.00',
      flatRateMonthlyPct: '1.85',
      flatRateAnnualPct: '22.20',
      totalTenorMonths: 18,
      gracePeriodMonths: 3,
      principalInstalments: 15,
      adminFeePct: '2.00',
      provisiAmount: '1500000.00',
      instalmentCurrency: 'IDR',
      requiresFxConvert: false,
      akadDate: '2026-01-15',
    });

    expect(res.summary.monthlyPrincipal).toBe('3000000.00');
    expect(res.summary.normalInstalment).toBe('3832500.00');
    expect(res.summary.totalInterest).toBe('14985000.00');
    expect(res.schedule[17]!.outstanding).toBe('0.00');
  });

  it('reproduces PDL Korea 12M exact-zero rounding rule (Rp 76,087,000 @ 2.00%/mo, 3M grace)', () => {
    const res = generateFlatRateSchedule({
      plafond: '76087000.00',
      flatRateMonthlyPct: '2.00',
      flatRateAnnualPct: '24.00',
      totalTenorMonths: 12,
      gracePeriodMonths: 3,
      principalInstalments: 9,
      adminFeePct: '2.00',
      provisiAmount: '0.00',
      instalmentCurrency: 'IDR',
      requiresFxConvert: false,
      akadDate: '2026-03-10',
    });

    expect(res.summary.monthlyInterest).toBe('1521740.00');
    expect(res.summary.gracePeriodHold).toBe('4565220.00');
    expect(res.summary.monthlyPrincipal).toBe('8454111.00');
    expect(res.summary.principalRemainder).toBe('1.00');
    expect(res.summary.finalMonthPrincipal).toBe('8454112.00');
    expect(res.summary.normalInstalment).toBe('9975851.00');
    expect(res.summary.finalMonthInstalment).toBe('9975852.00');

    // Months 4..11 charge 8,454,111; month 12 charges 8,454,112 -> OS lands at exact 0.00
    expect(res.schedule[3]!.principal).toBe('8454111.00');
    expect(res.schedule[10]!.principal).toBe('8454111.00');
    expect(res.schedule[11]!.principal).toBe('8454112.00');
    expect(res.schedule[11]!.outstanding).toBe('0.00');
    expect(res.summary.totalPrincipal).toBe('76087000.00');
  });

  it('applies RIPLAY due-date clamping for month-end dates and leap years', () => {
    expect(addMonthsSameDayOrLastDay('2026-11-25', 1)).toBe('2026-12-25');
    expect(addMonthsSameDayOrLastDay('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonthsSameDayOrLastDay('2024-01-31', 1)).toBe('2024-02-29');
    expect(addMonthsSameDayOrLastDay('2026-01-31', 3)).toBe('2026-04-30');
  });
});
