
import { ModelPrediction } from '../../domain/types';

export interface PredictionRepository {
  saveAll(modelName: string, predictions: ModelPrediction[]): Promise<void>;
  loadAll(modelName: string): Promise<ModelPrediction[]>;
}
