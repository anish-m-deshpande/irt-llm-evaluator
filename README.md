# Insurance LEGO IRT Toy CA

A TypeScript implementation demonstrating how **Item Response Theory (IRT)** can dramatically reduce AI model evaluation costs for insurance claim adjudication.

## What This Does

This project uses **IRT (Item Response Theory)**, a psychometric approach, to efficiently compare AI models on insurance claim adjudication tasks.

### The Problem It Solves

Traditional AI model evaluation on 100+ test cases can be expensive due to multiple API calls. IRT-based testing allows for calibration with a baseline model, identifying a small set of highly "discriminating" test cases (e.g., 12 instead of 100). New model variants can then be tested on these few cases, statistically estimating performance on the entire set. This leads to significant **cost savings** (e.g., 88% fewer API calls).

## Key Benefits of IRT for AI Testing:
1.  **Efficiency:** Test on a small subset of cases (e.g., 12 instead of 100).
2.  **Cost Savings:** Significantly reduce API calls for model evaluation.
3.  **Statistical Rigor:** Provides statistically sound estimates of model performance.

## System Overview (Simplified)

The core idea involves:
1.  Generating cases with AI-adjudicated gold labels.
2.  Testing a baseline model on these cases.
3.  Calibrating an IRT model to understand item difficulty and how well cases differentiate models.
4.  Selecting the most informative cases based on IRT parameters.
5.  Testing new models only on these informative cases.
6.  Using IRT to estimate the new model's overall ability from the sparse data.

## Setup

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment
Create a `.env` file in the root with your OpenAI API key and model choices:
```env
OPENAI_API_KEY=your-api-key-here
OPENAI_MODEL_GOLD=gpt-4o # Model for gold standard labels
OPENAI_MODEL=gpt-4o     # Baseline model
OPENAI_MODEL_V2=gpt-4o-mini # Comparison model
```

## Quick Start

Run the complete demonstration pipeline:
```bash
npm run demo
```
This command will:
-   Generate synthetic insurance cases with gold labels.
-   Test a baseline model (gpt-4o).
-   Calibrate the IRT model.
-   Select informative cases.
-   Test a comparison model (gpt-4o-mini) on the selected cases.
-   Estimate the comparison model's overall performance using IRT.

Expected runtime: 5-10 minutes (~212 API calls for the first run).

## Architecture

The project follows Clean Architecture principles, separating code into `domain` (core logic), `application` (use cases), `infrastructure` (adapters for external services like LLMs and persistence), and `interfaces` (CLI entry point).