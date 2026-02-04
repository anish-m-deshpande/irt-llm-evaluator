
import { describe, it, expect } from 'vitest';
import { GoldAdjudication, ModelPrediction } from '../types';
import {
  scoreDecisionAccuracy,
  scoreReasonsF1,
  scoreCitationHitRate,
  scoreRationaleQuality,
} from './scoring';

describe('scoring functions', () => {
  const gold: GoldAdjudication = {
    decision: 'approve',
    reasons: ['coverage_lapsed', 'preauth_missing'],
    citations: ['clause1', 'clause2'],
  };

  const prediction: ModelPrediction = {
    caseId: '123',
    modelName: 'test-model',
    predictedDecision: 'approve',
    predictedReasons: ['coverage_lapsed', 'deductible_not_met'],
    predictedCitations: ['clause1', 'clause3'],
    rationaleText: 'The claim is approved because of coverage_lapsed and clause1.',
    meta: {
      runId: 'abc',
      createdAt: new Date().toISOString(),
      seed: 123,
    },
  };

  it('should score decision accuracy correctly', () => {
    expect(scoreDecisionAccuracy(gold, prediction)).toBe(1);
    const wrongPrediction = { ...prediction, predictedDecision: 'deny' } as ModelPrediction;
    expect(scoreDecisionAccuracy(gold, wrongPrediction)).toBe(0);
  });

  it('should score reasons F1 correctly', () => {
    // Precision: 1/2 = 0.5
    // Recall: 1/2 = 0.5
    // F1: 2 * (0.5 * 0.5) / (0.5 + 0.5) = 0.5
    expect(scoreReasonsF1(gold, prediction)).toBeCloseTo(0.5);
  });

  it('should score citation hit rate correctly', () => {
    // 1 out of 2 citations hit
    expect(scoreCitationHitRate(gold, prediction)).toBeCloseTo(0.5);
  });

  it('should score rationale quality correctly', () => {
    const insuranceCase = { documents: ['doc1', 'doc2'] };
    // +0.33 for mentioning 'coverage_lapsed'
    // +0.33 for mentioning 'clause1'
    expect(scoreRationaleQuality(gold, prediction, insuranceCase)).toBeCloseTo(0.66);
  });

  it('should handle request_info in rationale quality', () => {
    const goldRequestInfo: GoldAdjudication = { ...gold, decision: 'request_info' };
    const predictionRequestInfo: ModelPrediction = { ...prediction, predictedDecision: 'request_info', predictedReasons: [], predictedCitations: [], rationaleText: 'Requesting doc1' };
    const insuranceCase = { documents: ['doc1'] };
    // 0 for mentioning a reason
    // 0 for mentioning a citation
    // +0.33 for mentioning a missing doc
    expect(scoreRationaleQuality(goldRequestInfo, predictionRequestInfo, insuranceCase)).toBeCloseTo(0.33);
  });
});
