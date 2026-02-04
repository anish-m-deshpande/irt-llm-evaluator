
import { promises as fs } from 'fs';
import path from 'path';
import { CaseRepository } from '../../../application/ports/CaseRepository';
import { InsuranceCase } from '../../../domain/types';

const DATA_DIR = path.join(__dirname, '../../../../data');
const CASES_PATH = path.join(DATA_DIR, 'cases.jsonl');
const POLICY_CLAUSES_PATH = path.join(DATA_DIR, 'policy_clauses.json');

export class FileCaseRepository implements CaseRepository {
  async saveAll(cases: InsuranceCase[]): Promise<void> {
    await fs.mkdir(DATA_DIR, { recursive: true });

    const caseLines = cases.map(c => JSON.stringify(c)).join('\n');
    await fs.writeFile(CASES_PATH, caseLines);

    const policyClauses = cases[0]?.policyClauses || [];
    await fs.writeFile(POLICY_CLAUSES_PATH, JSON.stringify(policyClauses, null, 2));
  }

  async loadAll(): Promise<InsuranceCase[]> {
    try {
      const caseLines = await fs.readFile(CASES_PATH, 'utf-8');
      return caseLines.split('\n').filter(Boolean).map(line => JSON.parse(line));
    } catch (error: any) {
        if (error.code === 'ENOENT') {
            return [];
        }
        throw error;
    }
  }
}
