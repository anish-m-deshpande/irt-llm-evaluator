
import { InsuranceCase, ModelPrediction } from '../../domain/types';

export interface Adjudicator {
  adjudicate(caseData: InsuranceCase): Promise<ModelPrediction>;
}
