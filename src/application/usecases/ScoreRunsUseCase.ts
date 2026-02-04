
import { CaseRepository } from '../ports/CaseRepository';
import { PredictionRepository } from '../ports/PredictionRepository';
import { scoreDecisionAccuracy, scoreReasonsF1, scoreCitationHitRate, scoreRationaleQuality } from '../../domain/services/scoring';
import { promises as fs } from 'fs';
import path from 'path';

const RUNS_DIR = path.join(__dirname, '../../../runs');

interface ScoredItem {
  caseId: string;
  decisionAcc: number;
  reasonsF1: number;
  citationHitRate: number;
  rationaleQuality: number;
}

interface Summary {
  modelName: string;
  avgDecisionAcc: number;
  avgReasonsF1: number;
  avgCitationHitRate: number;
  avgRationaleQuality: number;
}

export class ScoreRunsUseCase {
  constructor(
    private caseRepository: CaseRepository,
    private predictionRepository: PredictionRepository
  ) {}

  async execute(models: string[]): Promise<void> {
    const cases = await this.caseRepository.loadAll();
    const summaries: Summary[] = [];

    for (const modelName of models) {
      const predictions = await this.predictionRepository.loadAll(modelName);
      const scoredItems: ScoredItem[] = [];

      for (const prediction of predictions) {
        const caseData = cases.find(c => c.caseId === prediction.caseId);
        if (!caseData) continue;

        const decisionAcc = scoreDecisionAccuracy(caseData.gold, prediction);
        const reasonsF1 = scoreReasonsF1(caseData.gold, prediction);
        const citationHitRate = scoreCitationHitRate(caseData.gold, prediction);
        const rationaleQuality = scoreRationaleQuality(caseData.gold, prediction, caseData);

        scoredItems.push({
          caseId: caseData.caseId,
          decisionAcc,
          reasonsF1,
          citationHitRate,
          rationaleQuality,
        });
      }

      const avgDecisionAcc = this.average(scoredItems.map(s => s.decisionAcc));
      const avgReasonsF1 = this.average(scoredItems.map(s => s.reasonsF1));
      const avgCitationHitRate = this.average(scoredItems.map(s => s.citationHitRate));
      const avgRationaleQuality = this.average(scoredItems.map(s => s.rationaleQuality));

      const summary: Summary = {
        modelName,
        avgDecisionAcc,
        avgReasonsF1,
        avgCitationHitRate,
        avgRationaleQuality,
      };

      summaries.push(summary);

      const modelRunDir = path.join(RUNS_DIR, modelName);
      await fs.mkdir(modelRunDir, { recursive: true });

      const scoredItemsPath = path.join(modelRunDir, 'scored_items.jsonl');
      const scoredItemsLines = scoredItems.map(s => JSON.stringify(s)).join('\n');
      await fs.writeFile(scoredItemsPath, scoredItemsLines);

      const summaryPath = path.join(modelRunDir, 'summary.json');
      await fs.writeFile(summaryPath, JSON.stringify(summary, null, 2));
    }

    console.table(summaries);
  }

  private average(arr: number[]): number {
    if (arr.length === 0) return 0;
    return arr.reduce((acc, val) => acc + val, 0) / arr.length;
  }
}
