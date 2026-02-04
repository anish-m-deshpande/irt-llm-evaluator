
import { promises as fs } from 'fs';
import path from 'path';

interface Calibration {
    items: { [key: string]: { a: number, b: number } };
}

interface ScoredItem {
    caseId: string;
    decisionAcc: number;
}

function sigmoid(x: number): number {
    return 1 / (1 + Math.exp(-x));
}

function logLikelihood(theta: number, items: {a: number, b: number, y: number}[]): number {
    let ll = 0;
    for (const item of items) {
        const p = sigmoid(item.a * theta - item.b);
        ll += item.y * Math.log(p) + (1 - item.y) * Math.log(1 - p);
    }
    return ll;
}

export class EstimateAbilityUseCase {
  async execute(calibrationPath: string, modelName: string, selectedItems: string[]): Promise<void> {
    const calibration: Calibration = JSON.parse(await fs.readFile(calibrationPath, 'utf-8'));
    const scoredItemsPath = path.join(__dirname, `../../../runs/${modelName}/scored_items.jsonl`);
    const allScoredItems: ScoredItem[] = (await fs.readFile(scoredItemsPath, 'utf-8')).split('\n').filter(Boolean).map(line => JSON.parse(line));

    const itemsForEstimation = allScoredItems
        .filter(item => selectedItems.includes(item.caseId))
        .map(item => ({ a: calibration.items[item.caseId].a, b: calibration.items[item.caseId].b, y: item.decisionAcc }));

    // Grid search for theta
    let bestTheta = 0;
    let maxLikelihood = -Infinity;
    for (let theta = -5; theta <= 5; theta += 0.01) {
        const ll = logLikelihood(theta, itemsForEstimation);
        if (ll > maxLikelihood) {
            maxLikelihood = ll;
            bestTheta = theta;
        }
    }

    // Second derivative for standard error
    let second_derivative = 0;
    for (const item of itemsForEstimation) {
        const p = sigmoid(item.a * bestTheta - item.b);
        second_derivative -= item.a**2 * p * (1 - p);
    }
    const se = Math.sqrt(-1 / second_derivative);

    const result = {
        theta: bestTheta,
        se,
        ci95: [bestTheta - 1.96 * se, bestTheta + 1.96 * se]
    }

    const outputPath = path.join(__dirname, `../../../runs/${modelName}/irt_score.json`);
    await fs.writeFile(outputPath, JSON.stringify(result, null, 2));
    console.log(`Fast score for ${modelName}:`, result);
  }
}
