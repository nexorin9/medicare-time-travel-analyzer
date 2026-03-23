# Medicare Settlement Time Travel Analyzer

Treat DRG/DIP settlement as "time travel", detecting time logic conflicts in settlement data (such as cost inversion, post-diagnosis, spatiotemporal jumps, etc.), and using LLM to generate readable risk reports to help hospital医保 departments and quality control departments conduct self-inspections.

## Features

- **Timeline Reconstruction**: Convert patient hospitalization data into a timeline, clearly showing the chronological order of costs, diagnoses, and surgeries
- **Anomaly Detection Rules**:
  - Cost Inversion Detection: Abnormal costs incurred after discharge
  - Post-diagnosis Detection: Rare diseases found in discharge diagnosis but no related records at admission
  - Spatiotemporal Jump Detection: Timestamp disordering, abnormal time intervals
  - Diagnosis-Treatment Matching Check
- **LLM Intelligent Analysis**: Use large language models to generate readable risk reports and rectification suggestions
- **CLI Interactive Interface**: A concise command-line tool convenient for integration into workflows

## Quick Start

### Installation

```bash
cd medicare-time-travel-analyzer
npm install
```

### Run Demo

```bash
# Windows
.\run-demo.ps1

# Linux/Mac
./run-demo.sh
```

### Manual Usage

```bash
# Generate simulation data
npm run generate -- --output data/mock/patients.json

# Analyze data
npm run analyze -- --input data/mock/patients.json --output data/output/analysis.json

# Generate LLM report
npm run report -- --input data/output/analysis.json --output data/output/report.md
```

## Command Reference

| Command | Description |
|---------|-------------|
| `generate` | Generate simulated patient data |
| `analyze` | Run rule engine to analyze data |
| `report` | Generate LLM analysis report |
| `demo` | Run complete demo flow with one click |

### Parameter Reference

| Parameter | Description |
|-----------|-------------|
| `--input` | Input data path |
| `--output` | Output file path |
| `--mode` | Run mode (normal/skip-llm) |

## Project Structure

```
medicare-time-travel-analyzer/
├── src/
│   ├── cli/          # CLI interface
│   ├── core/         # Core logic (models, rule engine)
│   ├── report/       # Report generation (LLM processing)
│   └── utils/        # Utility functions
├── data/
│   ├── example/      # Example data
│   └── mock/         # Generated simulation data (runtime)
├── dist/             # Compilation output
├── package.json
└── tsconfig.json
```

## Tech Stack

- TypeScript
- Node.js
- Commander.js (CLI)
- Chalk (colored output)
- LLM API (OpenAI / Chinese large models)

## References

- DRG/DIP Payment Reform Policy Documents
- Medical Quality Control Regulations
- Medicare Settlement Data Standards

## Frequently Asked Questions (FAQ)

### Q1: Who is this tool suitable for?

**A:** This tool is mainly for:
- **Hospital Medical Insurance Office**: Self-inspection of医保settlement data, identifying potential compliance risks
- **Hospital Quality Control Department**: Assisting medical quality control and medical record quality control
- **Hospital Information Department**: Integrating into existing information systems for data monitoring capabilities
- **Medical Insurance Regulatory Agencies**: Assisting flight inspections and compliance audits

### Q2: Is it necessary to use a paid API for LLM analysis?

**A:** Not necessarily. The LLM analyzer supports multiple API providers (OpenAI, Zhipu, Tongyi Qianwen, etc.) and also supports locally deployed models. If you don't have an API key temporarily, you can use the `--skip-llm` parameter for a quick demo; the rule engine will still work normally.

### Q3: How to understand the concept of "time travel"?

**A:** "Time travel" is a metaphor, treating医保settlement data as records spanning the time dimension. We focus on the following "abnormal time trajectories":
- **Cost Inversion**: Abnormal costs after discharge (similar to time reversal)
- **Post-diagnosis**: "Discovery" of serious diseases only at discharge (similar to future information leakage)
- **Spatiotemporal Jump**: Timestamp disordering (similar to timeline misalignment)

### Q4: Can the rule engine be customized?

**A:** Yes, the rule engine adopts a modular design and custom rules can be added by implementing the `Rule` interface. Please refer to `src/core/RuleEngine.ts` and `src/core/rules/` directory.

### Q5: What data input formats are supported?

**A:** Currently supports patient data in JSON format, with example data located in the `data/example/` directory. Future plans include supporting data formats directly exported from Hospital Information Systems (HIS).

### Q6: How to interpret risk scores?

**A:** Risk scores range from 0-100, classified as follows:
| Risk Level | Score Range | Description |
|-----------|-------------|-------------|
| Low Risk | < 40 | Data is basically reasonable, no obvious anomalies |
| Medium Risk | 40-70 | Some anomalies need attention |
| High Risk | > 70 | Serious anomalies requiring focused review |
| Critical Risk | > 90 | Very likely医保violation behavior |

### Q7: What types of医保violations can be detected?

**A:** Currently supports detection of:
- **Cost Inversion**: Abnormal costs after discharge
- **Post-diagnosis**: High-weight diseases suddenly appearing at discharge
- **Spatiotemporal Jump**: Timestamp disordering
- **Diagnosis-Treatment Mismatch**: Surgery does not match diagnosis
- **Fake Hospitalization**: Fictional hospitalization records (identified through data pattern recognition)

### Q8: How to contribute code or report issues?

**A:** Welcome to participate via:
- Submitting Issues to report problems or propose new features
- Submitting Pull Requests to fix bugs or add features
- Contacting the author for commercial support

---

## Support Author

If you find this project helpful, welcome to support with a donation!
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Cryptocurrency | Address |
|---------------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
