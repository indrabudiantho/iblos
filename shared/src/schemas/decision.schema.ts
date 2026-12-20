import { z } from 'zod';
import { MonetaryStringSchema, RateStringSchema } from './application.schema.js';

export const DecisionOutcomeEnum = z.enum(['AUTO_APPROVE', 'MANUAL_REVIEW', 'AUTO_REJECT']);
export type DecisionOutcome = z.infer<typeof DecisionOutcomeEnum>;

export const TriggeredRuleSchema = z.object({
  ruleCode: z.string().min(1),
  ruleName: z.string().min(1),
  severity: z.enum(['HARD_REJECT', 'REFER', 'INFO']),
  passed: z.boolean(),
  actualValue: z.string(),
  thresholdValue: z.string(),
  reason: z.string(),
});
export type TriggeredRule = z.infer<typeof TriggeredRuleSchema>;

export const RacEvaluationResultSchema = z.object({
  ruleVersion: z.string().min(1),
  outcome: DecisionOutcomeEnum,
  computedDsr: RateStringSchema,
  recommendedPrincipal: MonetaryStringSchema,
  triggeredRules: z.array(TriggeredRuleSchema),
});
export type RacEvaluationResult = z.infer<typeof RacEvaluationResultSchema>;
