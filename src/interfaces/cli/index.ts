
import { Command } from 'commander';
import { GenerateCasesUseCase } from '../../application/usecases/GenerateCasesUseCase';
import { FileCaseRepository } from '../../infrastructure/adapters/persistence/FileCaseRepository';
import { FilePredictionRepository } from '../../infrastructure/adapters/persistence/FilePredictionRepository';
import { OpenAIAdjudicator } from '../../infrastructure/adapters/llm/OpenAIAdjudicator';
import { ScoreRunsUseCase } from '../../application/usecases/ScoreRunsUseCase';
import { CalibrateIrtModelUseCase } from '../../application/usecases/CalibrateIrtModelUseCase';
import { SelectInformativeItemsUseCase } from '../../application/usecases/SelectInformativeItemsUseCase';
import { EstimateAbilityUseCase } from '../../application/usecases/EstimateAbilityUseCase';
import { OpenAIAdjudicatorV2 } from '../../infrastructure/adapters/llm/OpenAIAdjudicatorV2';
import { OpenAIGoldLabelAdjudicator } from '../../infrastructure/adapters/llm/OpenAIGoldLabelAdjudicator';

const program = new Command();

program
  .version('1.0.0')
  .description('A simple CLI for the insurance-lego-irt-toy-ca project');

program
  .command('run:models')
  .description('Run models on a subset of cases')
  .option('--models <string>', 'Models to run', 'openai')
  .option('--seed <number>', 'Seed for random number generator', '42')
  .option('--subset <number>', 'Number of cases to run', '20')
  .action(async (options) => {
    const models = options.models.split(',');
    const seed = parseInt(options.seed, 10);
    const subset = parseInt(options.subset, 10);
    const caseRepository = new FileCaseRepository();
    const cases = await caseRepository.loadAll();
    const adjudicator = new OpenAIAdjudicator();
    const predictionRepository = new FilePredictionRepository();

    const casesToRun = cases.slice(0, subset);
    const predictions = [];

    for (const caseData of casesToRun) {
        console.log(`Adjudicating case ${caseData.caseId} with ${models.join(', ')}...`);
        if (models.includes('openai')) {
            const prediction = await adjudicator.adjudicate(caseData);
            predictions.push(prediction);
        }
    }

    if (models.includes('openai')) {
        await predictionRepository.saveAll('openai', predictions);
        console.log(`Saved ${predictions.length} predictions for openai model.`);
    }
  });

program
  .command('gen:cases')
  .description('Generate synthetic cases')
  .option('--count <number>', 'Number of cases to generate', '80')
  .option('--seed <number>', 'Seed for random number generator', '42')
  .option('--use-ai-gold', 'Use AI to generate logically sound gold labels (slower but better quality)')
  .action(async (options) => {
    const count = parseInt(options.count, 10);
    const seed = parseInt(options.seed, 10);
    const caseRepository = new FileCaseRepository();
    
    // If --use-ai-gold flag is set, use AI to generate gold labels
    const goldLabelAdjudicator = options.useAiGold ? new OpenAIGoldLabelAdjudicator() : undefined;
    
    const generateCasesUseCase = new GenerateCasesUseCase(caseRepository, goldLabelAdjudicator);
    await generateCasesUseCase.execute(seed, count);
  });

program
  .command('score:runs')
  .description('Score model runs')
  .action(async (options) => {
    const models = ['openai']; // For now, we only have one model
    const caseRepository = new FileCaseRepository();
    const predictionRepository = new FilePredictionRepository();
    const scoreRunsUseCase = new ScoreRunsUseCase(caseRepository, predictionRepository);
    await scoreRunsUseCase.execute(models);
  });

program
  .command('irt:calibrate')
  .description('Calibrate IRT model')
  .option('--models <string>', 'Models to run', 'weak,medium,strong,noisystrong,openai')
  .option('--seed <number>', 'Seed for random number generator', '42')
  .option('--steps <number>', 'Number of optimization steps', '1000')
  .option('--lr <number>', 'Learning rate for optimizer', '0.01')
  .action(async (options) => {
    const models = options.models.split(',');
    const seed = parseInt(options.seed, 10);
    const steps = parseInt(options.steps, 10);
    const lr = parseFloat(options.lr);
    const calibrateIrtModelUseCase = new CalibrateIrtModelUseCase();
    await calibrateIrtModelUseCase.execute(models, seed, steps, lr);
  });

program
  .command('irt:fastscore')
  .description('Fast score a model using IRT')
  .option('--cal <string>', 'Path to calibration file', 'calibration/decision_2pl.json')
  .option('--model <string>', 'Model to score', 'openai_prompt_v2')
  .option('-k, --k <number>', 'Number of items to use for scoring', '12')
  .action(async (options) => {
    const { cal, model, k } = options;
    const selectInformativeItemsUseCase = new SelectInformativeItemsUseCase();
    const selectedItems = await selectInformativeItemsUseCase.execute(cal, parseInt(k, 10));
    
    const estimateAbilityUseCase = new EstimateAbilityUseCase();
    await estimateAbilityUseCase.execute(cal, model, selectedItems);
  });

program
  .command('demo')
  .description('Run a full demo of the system')
  .action(async () => {
    const caseRepository = new FileCaseRepository();
    const predictionRepository = new FilePredictionRepository();

    // 1. Generate cases with AI-generated gold labels for quality
    console.log('Generating cases with AI-generated gold labels...');
    const goldLabelAdjudicator = new OpenAIGoldLabelAdjudicator();
    const generateCasesUseCase = new GenerateCasesUseCase(caseRepository, goldLabelAdjudicator);
    await generateCasesUseCase.execute(42, 100);

    // 2. Run baseline models
    console.log('Running baseline models...');
    const adjudicator = new OpenAIAdjudicator();
    const cases = await caseRepository.loadAll();
    const predictions = [];
    for (const caseData of cases) {
        const prediction = await adjudicator.adjudicate(caseData);
        predictions.push(prediction);
    }
    await predictionRepository.saveAll('openai', predictions);

    // 3. Score baseline
    console.log('Scoring baseline...');
    const scoreRunsUseCase = new ScoreRunsUseCase(caseRepository, predictionRepository);
    await scoreRunsUseCase.execute(['openai']);

    // 4. Calibrate
    console.log('Calibrating...');
    const calibrateIrtModelUseCase = new CalibrateIrtModelUseCase();
    await calibrateIrtModelUseCase.execute(['openai'], 42, 1000, 0.01);

    // 5. Create a second OpenAI adjudicator variant
    console.log('Running second OpenAI adjudicator variant...');
    const adjudicatorV2 = new OpenAIAdjudicatorV2();
    const selectInformativeItemsUseCase = new SelectInformativeItemsUseCase();
    const selectedItems = await selectInformativeItemsUseCase.execute('calibration/decision_2pl.json', 12);
    const casesForV2 = cases.filter(c => selectedItems.includes(c.caseId));
    const predictionsV2 = [];
    for (const caseData of casesForV2) {
        const prediction = await adjudicatorV2.adjudicate(caseData);
        predictionsV2.push(prediction);
    }
    await predictionRepository.saveAll('openai_prompt_v2', predictionsV2);

    // 6. Score V2 variant
    console.log('Scoring V2 variant...');
    await scoreRunsUseCase.execute(['openai_prompt_v2']);

    // 7. Fast-score it and print comparison vs others
    console.log('Fast-scoring second variant...');
    const estimateAbilityUseCase = new EstimateAbilityUseCase();
    await estimateAbilityUseCase.execute('calibration/decision_2pl.json', 'openai_prompt_v2', selectedItems);
  });

program
  .command('hello')
  .action(() => {
    console.log('Hello, world!');
  });

program.parse(process.argv);
