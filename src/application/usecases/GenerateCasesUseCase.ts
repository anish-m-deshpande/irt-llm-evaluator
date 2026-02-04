
import { InsuranceCase, GoldAdjudication, ReasonCode, InsuranceCaseSchema } from '../../domain/types';
import { CaseRepository } from '../ports/CaseRepository';
import { Adjudicator } from '../ports/Adjudicator';

// A simple pseudo-random number generator for deterministic output
class SeededRandom {
  private seed: number;
  constructor(seed: number) {
    this.seed = seed;
  }
  next(): number {
    this.seed = (this.seed * 9301 + 49297) % 233280;
    return this.seed / 233280;
  }
}

const POLICY_CLAUSES_BY_TYPE = {
  health: [
    { clauseId: 'hl-01', text: 'Pre-authorization is required for all hospital stays.' },
    { clauseId: 'hl-02', text: 'Coverage for out-of-network providers is limited to 50% of the cost.' },
    { clauseId: 'hl-03', text: 'The annual deductible is $500.' },
    { clauseId: 'hl-04', text: 'Services must be deemed medically necessary by a qualified physician.' },
    { clauseId: 'hl-05', text: 'Claims must be filed within 90 days of the service date.' },
  ],
  dental: [
    { clauseId: 'dt-01', text: 'Routine dental cleanings are covered twice per year.' },
    { clauseId: 'dt-02', text: 'Orthodontic treatment requires pre-authorization and has a lifetime maximum of $2000.' },
    { clauseId: 'dt-03', text: 'Cosmetic procedures are not covered under this policy.' },
    { clauseId: 'dt-04', text: 'The annual deductible for dental services is $50.' },
    { clauseId: 'dt-05', text: 'Emergency dental care is covered at 80% after deductible.' },
  ],
  pharmacy: [
    { clauseId: 'rx-01', text: 'Generic medications have a $10 copay; brand-name medications have a $35 copay.' },
    { clauseId: 'rx-02', text: 'Prior authorization is required for specialty medications.' },
    { clauseId: 'rx-03', text: 'Prescriptions must be filled at in-network pharmacies for coverage.' },
    { clauseId: 'rx-04', text: 'Mail-order pharmacy provides a 90-day supply with reduced copay.' },
    { clauseId: 'rx-05', text: 'Over-the-counter medications are not covered unless prescribed by a physician.' },
  ],
  auto: [
    { clauseId: 'au-01', text: 'Collision coverage has a $500 deductible.' },
    { clauseId: 'au-02', text: 'Comprehensive coverage applies to theft, vandalism, and natural disasters.' },
    { clauseId: 'au-03', text: 'Rental car reimbursement is limited to $30 per day for up to 30 days.' },
    { clauseId: 'au-04', text: 'Towing and roadside assistance are included up to $100 per incident.' },
    { clauseId: 'au-05', text: 'Claims must be reported within 24 hours of the incident.' },
  ],
};

export class GenerateCasesUseCase {
  constructor(
    private caseRepository: CaseRepository,
    private goldLabelAdjudicator?: Adjudicator  // Optional: use AI to generate gold labels
  ) {}

  async execute(seed: number, count: number): Promise<void> {
    const random = new SeededRandom(seed);
    const cases: InsuranceCase[] = [];

    for (let i = 0; i < count; i++) {
      const difficultyTag = this.getDifficulty(random);
      const claimType = this.getClaimType(random);
      const policyClauses = POLICY_CLAUSES_BY_TYPE[claimType];
      const claimFacts = this.generateClaimFacts(random, claimType);
      
      // Create case without gold label initially
      const caseWithoutGold: Omit<InsuranceCase, 'gold'> & { gold?: GoldAdjudication } = {
        caseId: `case-${i + 1}`,
        claimType,
        policyClauses,
        claimFacts,
        documents: [],
        tags: { difficultyTag, scenarioTag: 'synthetic' },
      };
      
      // If adjudicator provided, use AI to generate logically sound gold labels
      if (this.goldLabelAdjudicator) {
        console.log(`Generating gold label for ${caseWithoutGold.caseId} using AI...`);
        
        // Temporarily set a placeholder gold to satisfy type requirements
        const tempCase = { ...caseWithoutGold, gold: { decision: 'approve' as const, reasons: [], citations: [] } };
        
        const prediction = await this.goldLabelAdjudicator.adjudicate(tempCase as InsuranceCase);
        
        caseWithoutGold.gold = {
          decision: prediction.predictedDecision,
          reasons: prediction.predictedReasons,
          citations: prediction.predictedCitations,
        };
      } else {
        // Fall back to random generation (old behavior)
        caseWithoutGold.gold = this.generateGoldLabel(random, difficultyTag, claimType);
      }
      
      cases.push(caseWithoutGold as InsuranceCase);
    }

    await this.caseRepository.saveAll(cases);

    console.log('Generated cases by claim type:');
    this.logCounts(cases.map(c => c.claimType));
    console.log('Generated cases by difficulty:');
    this.logCounts(cases.map(c => c.tags.difficultyTag));
  }

  private getDifficulty(random: SeededRandom): 'easy' | 'medium' | 'hard' {
    const r = random.next();
    if (r < 0.33) return 'easy';
    if (r < 0.66) return 'medium';
    return 'hard';
  }

  private getClaimType(random: SeededRandom): 'auto' | 'health' | 'dental' | 'pharmacy' {
    const r = random.next();
    if (r < 0.25) return 'auto';
    if (r < 0.5) return 'health';
    if (r < 0.75) return 'dental';
    return 'pharmacy';
  }

  private generateClaimFacts(random: SeededRandom, claimType: 'auto' | 'health' | 'dental' | 'pharmacy'): string {
    const scenarios = {
      health: [
        'Patient presented to ER with chest pain. EKG and blood work performed.',
        'Scheduled outpatient surgery for knee arthroscopy after sports injury.',
        'Patient admitted for 3-day hospital stay for pneumonia treatment.',
        'MRI ordered for chronic back pain without prior conservative treatment.',
      ],
      dental: [
        'Patient requires crown replacement on molar due to fracture.',
        'Routine dental cleaning and X-rays performed at annual checkup.',
        'Orthodontic braces recommended for severe malocclusion.',
        'Emergency root canal performed after patient experienced severe tooth pain.',
      ],
      pharmacy: [
        'Patient prescribed brand-name statin medication for cholesterol management.',
        'Specialty biologic medication prescribed for rheumatoid arthritis.',
        'Patient filled insulin prescription at out-of-network pharmacy.',
        'Generic antibiotic prescribed for bacterial infection.',
      ],
      auto: [
        'Vehicle sustained front-end damage in collision with another car.',
        'Windshield cracked by road debris while driving on highway.',
        'Vehicle stolen from parking lot overnight and later recovered.',
        'Car requires towing after engine failure on interstate.',
      ],
    };
    const options = scenarios[claimType];
    return options[Math.floor(random.next() * options.length)];
  }

  private generateGoldLabel(random: SeededRandom, difficulty: 'easy' | 'medium' | 'hard', claimType: 'auto' | 'health' | 'dental' | 'pharmacy'): GoldAdjudication {
    const decision = this.getDecision(random, difficulty);
    const reasons = this.getReasons(random, decision, claimType);
    const citations = this.getCitations(random, reasons, claimType);
    return { decision, reasons, citations };
  }

  private getDecision(random: SeededRandom, difficulty: 'easy' | 'medium' | 'hard'): 'approve' | 'deny' | 'request_info' {
    const r = random.next();
    if (difficulty === 'easy') return 'approve';
    if (difficulty === 'medium') return r < 0.5 ? 'approve' : 'deny';
    return r < 0.33 ? 'approve' : r < 0.66 ? 'deny' : 'request_info';
  }

  private getReasons(random: SeededRandom, decision: 'approve' | 'deny' | 'request_info', claimType: 'auto' | 'health' | 'dental' | 'pharmacy'): ReasonCode[] {
    if (decision === 'approve') return [];
    const reasonOptionsByType: Record<string, ReasonCode[]> = {
      health: ['preauth_missing', 'not_medically_necessary', 'out_of_network', 'deductible_not_met'],
      dental: ['deductible_not_met', 'policy_exclusion', 'preauth_missing', 'missing_documentation'],
      pharmacy: ['preauth_missing', 'out_of_network', 'non_covered_service', 'coding_mismatch'],
      auto: ['deductible_not_met', 'late_filing', 'missing_documentation', 'policy_exclusion'],
    };
    const reasonOptions = reasonOptionsByType[claimType];
    return [reasonOptions[Math.floor(random.next() * reasonOptions.length)]];
  }

  private getCitations(random: SeededRandom, reasons: ReasonCode[], claimType: 'auto' | 'health' | 'dental' | 'pharmacy'): string[] {
    if (reasons.length === 0) return [];
    const policyClauses = POLICY_CLAUSES_BY_TYPE[claimType];
    return [policyClauses[Math.floor(random.next() * policyClauses.length)].clauseId];
  }

  private logCounts(arr: string[]): void {
    const counts = arr.reduce((acc, val) => {
      acc[val] = (acc[val] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    console.table(counts);
  }
}
