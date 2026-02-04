
import { InsuranceCase } from '../../domain/types';

export interface CaseRepository {
  saveAll(cases: InsuranceCase[]): Promise<void>;
  loadAll(): Promise<InsuranceCase[]>;
}
