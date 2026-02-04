
import { promises as fs } from 'fs';
import path from 'path';

interface Calibration {
    items: { [key: string]: { a: number, b: number } };
}

export class SelectInformativeItemsUseCase {
  async execute(calibrationPath: string, k: number): Promise<string[]> {
    const calibration: Calibration = JSON.parse(await fs.readFile(calibrationPath, 'utf-8'));
    const items = Object.entries(calibration.items);

    items.sort(([,a],[,b]) => a.b - b.b);
    const tercileSize = Math.floor(items.length / 3);
    const easy = items.slice(0, tercileSize);
    const medium = items.slice(tercileSize, 2 * tercileSize);
    const hard = items.slice(2 * tercileSize);

    const selectTopK = (arr: [string, {a: number, b: number}][], count: number) => {
        arr.sort(([,a],[,b]) => b.a - a.a);
        return arr.slice(0, count).map(([id]) => id);
    }

    const kPerTercile = Math.floor(k / 3);
    const selectedItems = [
        ...selectTopK(easy, kPerTercile),
        ...selectTopK(medium, kPerTercile),
        ...selectTopK(hard, kPerTercile)
    ];

    return selectedItems;
  }
}
