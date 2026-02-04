
import { AdamOptimizer } from '../../infrastructure/adapters/irt/AdamOptimizer';
import { promises as fs } from 'fs';
import path from 'path';

const CALIBRATION_DIR = path.join(__dirname, '../../../calibration');

interface ScoredItem {
  caseId: string;
  decisionAcc: number;
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

function softplus(x: number): number {
    return Math.log(1 + Math.exp(x));
}

function logLoss(y: number, p: number, epsilon = 1e-15): number {
    const p_clipped = Math.max(epsilon, Math.min(1 - epsilon, p));
    return - (y * Math.log(p_clipped) + (1-y) * Math.log(1 - p_clipped));
}

export class CalibrateIrtModelUseCase {
  async execute(models: string[], seed: number, steps: number, lr: number): Promise<void> {
    
    const data: { model: string, item: string, correct: number }[] = [];
    const allItems = new Set<string>();
    
    for (const modelName of models) {
        const scoredItemsPath = path.join(__dirname, `../../../runs/${modelName}/scored_items.jsonl`);
        const scoredItems: ScoredItem[] = (await fs.readFile(scoredItemsPath, 'utf-8')).split('\n').filter(Boolean).map(line => JSON.parse(line));
        for (const item of scoredItems) {
            data.push({ model: modelName, item: item.caseId, correct: item.decisionAcc });
            allItems.add(item.caseId);
        }
    }

    const nModels = models.length;
    const nItems = allItems.size;

    let a = new Map<string, number>();
    let b = new Map<string, number>();
    let theta = new Map<string, number>();

    for (const item of allItems) {
        a.set(item, 0);
        b.set(item, 0);
    }
    for (const model of models) {
        theta.set(model, 0);
    }

    const optimizer = new AdamOptimizer(lr);
    let total_loss = 0;

    for (let step = 0; step < steps; step++) {
        total_loss = 0;
        let grads = {
            a: new Map<string, number>(),
            b: new Map<string, number>(),
            theta: new Map<string, number>()
        };

        for (const item of allItems) {
            grads.a.set(item, 0);
            grads.b.set(item, 0);
        }

        for (const model of models) {
            grads.theta.set(model, 0);
        }


        for (const row of data) {
            const { model, item, correct } = row;
            const a_val = softplus(a.get(item)!) + 1e-3;
            const b_val = b.get(item)!;
            const theta_val = theta.get(model)!;

            const p = sigmoid(a_val * theta_val - b_val);
            total_loss += logLoss(correct, p);

            const grad_common = p - correct;
            grads.a.set(item, grads.a.get(item)! + grad_common * theta_val * a_val * (1 - 1/(1+Math.exp(a.get(item)!))));
            grads.b.set(item, grads.b.get(item)! - grad_common); 
            grads.theta.set(model, grads.theta.get(model)! + grad_common * a_val);
        }
        
        // Priors
        for(const model of models) {
            total_loss += (theta.get(model)! ** 2) / 2;
            grads.theta.set(model, grads.theta.get(model)! + theta.get(model)!);
        }
        for(const item of allItems) {
            total_loss += (b.get(item)! ** 2) / 18;
            grads.b.set(item, grads.b.get(item)! + b.get(item)! / 9);
            total_loss += (a.get(item)! ** 2) / 2;
            grads.a.set(item, grads.a.get(item)! + a.get(item)!);
        }

        const params = new Map([...a, ...b, ...theta]);
        const all_grads = new Map([...grads.a, ...grads.b, ...grads.theta]);
        const new_params = optimizer.update(params, all_grads);
        for(const key of new_params.keys()) {
            if (a.has(key)) a.set(key, new_params.get(key)!);
            else if (b.has(key)) b.set(key, new_params.get(key)!);
            else if (theta.has(key)) theta.set(key, new_params.get(key)!);
        } 
        

        if (step % 100 === 0) {
            console.log(`Step ${step}, Objective: ${total_loss / data.length}`);
        }
    }

    const items_out: {[key: string]: {a: number, b: number}} = {};
    for(const item of allItems) {
        items_out[item] = { a: softplus(a.get(item)!) + 1e-3, b: b.get(item)! };
    }

    const models_out: {[key: string]: {theta: number}} = {};
    for(const model of models) {
        models_out[model] = { theta: theta.get(model)! };
    }

    const output = {
      items: items_out,
      models: models_out,
      fit: { seed, steps, lr, objective: total_loss / data.length, nItems, nModels }
    };

    await fs.mkdir(CALIBRATION_DIR, { recursive: true });
    await fs.writeFile(`${CALIBRATION_DIR}/decision_2pl.json`, JSON.stringify(output, null, 2));
    
    console.log('Top 10 hardest items:');
    console.table(Object.entries(items_out).sort(([,a],[,b]) => b.b - a.b).slice(0, 10).map(([k,v]) => ({item: k, difficulty: v.b})));
    
    console.log('Top 10 most discriminating items:');
    console.table(Object.entries(items_out).sort(([,a],[,b]) => b.a - a.a).slice(0, 10).map(([k,v]) => ({item: k, discrimination: v.a})));
    
  }
}
