
import { Adjudicator } from '../../../application/ports/Adjudicator';
import { InsuranceCase, ModelPrediction, ReasonCodeSchema } from '../../../domain/types';
import openai from './OpenAIClient';
import { z } from 'zod';
import zodToJsonSchema from 'zod-to-json-schema';

const AdjudicationResultSchema = z.object({
  predictedDecision: z.enum(['approve', 'deny', 'request_info']),
  predictedReasons: z.array(ReasonCodeSchema),
  predictedCitations: z.array(z.string()),
  rationaleText: z.string(),
});

// Manually construct the schema for OpenAI (zodToJsonSchema has compatibility issues)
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

export class OpenAIAdjudicatorV2 implements Adjudicator {
  async adjudicate(caseData: InsuranceCase): Promise<ModelPrediction> {
    // V2 uses a different model for comparison (mini version is cheaper/faster but potentially less capable)
    const model = process.env.OPENAI_MODEL_V2 || 'gpt-4o-mini';
    const maxRetries = 2;

    for (let i = 0; i < maxRetries; i++) {
      try {
        const response = await openai.chat.completions.create({
          model,
          messages: [
            {
              role: 'system',
              content: this.createSystemPrompt(caseData),
            },
            {
              role: 'user',
              content: `Please adjudicate this case.`,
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
            modelName: model,
            meta: {
              runId: response.id,
              createdAt: new Date(response.created * 1000).toISOString(),
              seed: 0, // Not applicable for LLM
            },
          };
        }
        throw new Error("No tool call returned from LLM");
      } catch (error: any) {
        if (i === maxRetries - 1) {
          return this.fallback(caseData, model, error.message);
        }
      }
    }

    return this.fallback(caseData, model, 'Max retries reached');
  }

  private createSystemPrompt(caseData: InsuranceCase): string {
    return `
      You are an expert insurance claim adjudicator. Your task is to decide whether to approve, deny, or request more information for the given insurance case.
      
      **Case Details:**
      - Claim Type: ${caseData.claimType}
      - Claim Facts: ${caseData.claimFacts}
      - Documents: ${caseData.documents.join(', ') || 'None'}

      **Policy Clauses:**
      ${caseData.policyClauses.map(c => `- ${c.clauseId}: ${c.text}`).join('\n')}

      **Instructions:**
      1.  Decide to **approve**, **deny**, or **request_info**.
      2.  Provide reasons for your decision from the following list ONLY: ${ReasonCodeSchema.options.join(', ')}.
      3.  Cite the relevant policy clauses by their **clauseId** ONLY.
      4.  Write a short rationale for your decision, referencing the claim facts and documents.
    `;
  }

  private fallback(caseData: InsuranceCase, model: string, rationale: string): ModelPrediction {
    return {
      caseId: caseData.caseId,
      modelName: model,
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
