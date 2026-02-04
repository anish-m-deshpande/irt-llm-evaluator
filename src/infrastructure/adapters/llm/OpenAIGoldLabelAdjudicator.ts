import { Adjudicator } from '../../../application/ports/Adjudicator';
import { InsuranceCase, ModelPrediction, ReasonCodeSchema } from '../../../domain/types';
import openai from './OpenAIClient';
import { z } from 'zod';

const AdjudicationResultSchema = z.object({
  predictedDecision: z.enum(['approve', 'deny', 'request_info']),
  predictedReasons: z.array(ReasonCodeSchema),
  predictedCitations: z.array(z.string()),
  rationaleText: z.string(),
});

// Manually construct the schema for OpenAI (zodToJsonSchema has compatibility issues with zod v4)
const AdjudicationResultJsonSchema = {
  type: "object",
  properties: {
    predictedDecision: {
      type: "string",
      enum: ["approve", "deny", "request_info"]
    },
    predictedReasons: {
      type: "array",
      items: {
        type: "string",
        enum: ["coverage_lapsed", "preauth_missing", "deductible_not_met", "not_medically_necessary", "out_of_network", "missing_documentation", "non_covered_service", "coding_mismatch", "policy_exclusion", "late_filing"]
      }
    },
    predictedCitations: {
      type: "array",
      items: { type: "string" }
    },
    rationaleText: {
      type: "string"
    }
  },
  required: ["predictedDecision", "predictedReasons", "predictedCitations", "rationaleText"],
  additionalProperties: false
};

/**
 * OpenAI adjudicator specifically for generating high-quality gold labels.
 * Uses a configurable model (e.g., o1-mini, o1-preview) for better reasoning.
 */
export class OpenAIGoldLabelAdjudicator implements Adjudicator {
  private model: string;

  constructor() {
    // Use dedicated gold label model, fallback to regular model, then default
    this.model = process.env.OPENAI_MODEL_GOLD || process.env.OPENAI_MODEL || 'gpt-4o';
    console.log(`[Gold Label Adjudicator] Using model: ${this.model}`);
  }

  async adjudicate(caseData: InsuranceCase): Promise<ModelPrediction> {
    const maxRetries = 2;

    for (let i = 0; i < maxRetries; i++) {
      try {
        const response = await openai.chat.completions.create({
          model: this.model,
          messages: [
            {
              role: 'system',
              content: this.createSystemPrompt(caseData),
            },
            {
              role: 'user',
              content: `Please adjudicate this insurance case carefully and provide your expert decision.`,
            },
          ],
          tools: [
            {
              type: 'function',
              function: {
                name: 'adjudicate',
                description: 'Adjudicates an insurance claim based on the provided data.',
                parameters: AdjudicationResultJsonSchema,
              },
            },
          ],
          tool_choice: { type: 'function', function: { name: 'adjudicate' } },
        });

        if (response.usage) {
          console.log(`Token usage: ${JSON.stringify(response.usage)}`);
        }

        const toolCall = response.choices[0].message.tool_calls?.[0];
        if (toolCall?.type === 'function') {
          const result = AdjudicationResultSchema.parse(JSON.parse(toolCall.function.arguments));

          return {
            ...result,
            caseId: caseData.caseId,
            modelName: this.model,
            meta: {
              runId: response.id,
              createdAt: new Date(response.created * 1000).toISOString(),
              seed: 0,
            },
          };
        }
        throw new Error("No tool call returned from LLM");
      } catch (error: any) {
        if (i === maxRetries - 1) {
          return this.fallback(caseData, error.message);
        }
      }
    }

    return this.fallback(caseData, 'Max retries reached');
  }

  private createSystemPrompt(caseData: InsuranceCase): string {
    return `
      You are an expert insurance claim adjudicator with deep knowledge of insurance policy interpretation.
      Your task is to provide the definitive correct adjudication for this case, which will serve as the gold standard.
      
      **Case Details:**
      - Claim Type: ${caseData.claimType}
      - Claim Facts: ${caseData.claimFacts}
      - Documents: ${caseData.documents.join(', ') || 'None'}

      **Policy Clauses:**
      ${caseData.policyClauses.map(c => `- ${c.clauseId}: ${c.text}`).join('\n')}

      **Instructions:**
      1.  Carefully review all policy clauses and claim facts.
      2.  Decide to **approve**, **deny**, or **request_info** based on strict policy interpretation.
      3.  Provide specific reasons from this list if denying: ${ReasonCodeSchema.options.join(', ')}.
      4.  Cite the exact policy clause IDs that support your decision.
      5.  Write a clear, logical rationale explaining your decision with reference to the relevant clauses.
      
      Be thorough and consistent - your decision will be the reference standard.
    `;
  }

  private fallback(caseData: InsuranceCase, rationale: string): ModelPrediction {
    return {
      caseId: caseData.caseId,
      modelName: this.model,
      predictedDecision: 'request_info',
      predictedReasons: ['missing_documentation'],
      predictedCitations: [],
      rationaleText: `Fallback due to error: ${rationale}`,
      meta: {
        runId: 'fallback',
        createdAt: new Date().toISOString(),
        seed: 0,
      },
    };
  }
}
