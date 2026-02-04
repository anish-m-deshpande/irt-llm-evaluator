
import { z } from 'zod';

export const ReasonCodeSchema = z.enum([
  "coverage_lapsed",
  "preauth_missing",
  "deductible_not_met",
  "not_medically_necessary",
  "out_of_network",
  "missing_documentation",
  "non_covered_service",
  "coding_mismatch",
  "policy_exclusion",
  "late_filing",
]);

export type ReasonCode = z.infer<typeof ReasonCodeSchema>;

export const GoldAdjudicationSchema = z.object({
  decision: z.enum(["approve", "deny", "request_info"]),
  reasons: z.array(ReasonCodeSchema),
  citations: z.array(z.string()),
});

export type GoldAdjudication = z.infer<typeof GoldAdjudicationSchema>;

export const InsuranceCaseSchema = z.object({
  caseId: z.string(),
  claimType: z.enum(["auto", "health", "dental", "pharmacy"]),
  policyClauses: z.array(z.object({ clauseId: z.string(), text: z.string() })),
  claimFacts: z.string(),
  documents: z.array(z.string()),
  gold: GoldAdjudicationSchema,
  tags: z.object({
    difficultyTag: z.enum(["easy", "medium", "hard"]),
    scenarioTag: z.string(),
  }),
});

export type InsuranceCase = z.infer<typeof InsuranceCaseSchema>;

export const ModelPredictionSchema = z.object({
  caseId: z.string(),
  modelName: z.string(),
  predictedDecision: z.enum(["approve", "deny", "request_info"]),
  predictedReasons: z.array(ReasonCodeSchema),
  predictedCitations: z.array(z.string()),
  rationaleText: z.string(),
  meta: z.object({
    runId: z.string(),
    createdAt: z.string(),
    seed: z.number(),
  }),
});

export type ModelPrediction = z.infer<typeof ModelPredictionSchema>;


