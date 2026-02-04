
import type { GoldAdjudication, ModelPrediction, ReasonCode } from '../types';

export function scoreDecisionAccuracy(
  gold: GoldAdjudication,
  prediction: ModelPrediction
): 0 | 1 {
  return gold.decision === prediction.predictedDecision ? 1 : 0;
}

export function scoreReasonsF1(
  gold: GoldAdjudication,
  prediction: ModelPrediction
): number {
  const goldReasons = new Set(gold.reasons);
  const predictedReasons = new Set(prediction.predictedReasons);

  if (goldReasons.size === 0 && predictedReasons.size === 0) {
    return 1.0;
  }

  if (goldReasons.size === 0 || predictedReasons.size === 0) {
    return 0.0;
  }

  const truePositives = new Set([...goldReasons].filter(r => predictedReasons.has(r)))

  const precision = truePositives.size / predictedReasons.size;
  const recall = truePositives.size / goldReasons.size;

  if (precision + recall === 0) {
    return 0.0;
  }

  const f1 = 2 * (precision * recall) / (precision + recall);
  return f1;
}

export function scoreCitationHitRate(
  gold: GoldAdjudication,
  prediction: ModelPrediction
): number {
  const goldCitations = new Set(gold.citations);
  const predictedCitations = new Set(prediction.predictedCitations);

  if (goldCitations.size === 0 && predictedCitations.size === 0) {
    return 1.0;
  }

  if (goldCitations.size === 0) {
    return 0.0;
  }

  const hits = [...predictedCitations].filter(c => goldCitations.has(c));
  return hits.length / goldCitations.size;
}

export function scoreRationaleQuality(
  gold: GoldAdjudication,
  prediction: ModelPrediction,
  insuranceCase: { documents: string[] }
): number {
  let score = 0;

  const allReasons: ReasonCode[] = Array.from(new Set([...gold.reasons, ...prediction.predictedReasons]));
  if (allReasons.some(r => prediction.rationaleText.includes(r))) {
    score += 0.33;
  }

  if (gold.citations.some(c => prediction.rationaleText.includes(c))) {
    score += 0.33;
  }

  if (prediction.predictedDecision === 'request_info' && insuranceCase.documents.some(d => prediction.rationaleText.includes(d))) {
    score += 0.33;
  }

  return parseFloat(Math.min(1.0, score).toFixed(2));
}
