
import { promises as fs } from 'fs';
import path from 'path';
import { PredictionRepository } from '../../../application/ports/PredictionRepository';
import { ModelPrediction } from '../../../domain/types';

const RUNS_DIR = path.join(__dirname, '../../../../runs');

export class FilePredictionRepository implements PredictionRepository {
  async saveAll(modelName: string, predictions: ModelPrediction[]): Promise<void> {
    const modelRunDir = path.join(RUNS_DIR, modelName);
    await fs.mkdir(modelRunDir, { recursive: true });

    const predictionsPath = path.join(modelRunDir, 'predictions.jsonl');
    const predictionLines = predictions.map(p => JSON.stringify(p)).join('\n');
    await fs.writeFile(predictionsPath, predictionLines);
  }

  async loadAll(modelName: string): Promise<ModelPrediction[]> {
    const predictionsPath = path.join(RUNS_DIR, modelName, 'predictions.jsonl');
    try {
      const predictionLines = await fs.readFile(predictionsPath, 'utf-8');
      return predictionLines.split('\n').filter(Boolean).map(line => JSON.parse(line));
    } catch (error: any) {
        if (error.code === 'ENOENT') {
            return [];
        }
        throw error;
    }
  }
}
