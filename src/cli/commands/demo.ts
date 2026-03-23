/**
 * CLI demo 命令
 * 一键演示完整分析流程
 */

import { Command } from 'commander';
import chalk from 'chalk';
import fs from 'fs';
import path from 'path';

import { MockDataGenerator } from '../../core/MockDataGenerator';
import { RuleEngine, RuleFactory } from '../../core/RuleEngine';
import {
  ExportedData,
  MockDataConfig,
  AnalysisResult,
  PatientAnalysisResult,
} from '../../core/models';
import { printTitle, printSuccess, getRiskColor, Icons } from '../colors';

// 默认配置
const DEFAULT_CONFIG: MockDataConfig = {
  patientCount: 10,
  normalRatio: 0.8,
  anomalyConfig: {
    costInversionRatio: 0.05,
    diagnosisPostponementRatio: 0.05,
    timeJumpRatio: 0.05,
    timestampErrorRatio: 0.05,
  },
  startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
  endDate: new Date().toISOString(),
  deptDistribution: {
    INTERNAL: 0.30,
    SURGERY: 0.25,
    ICU: 0.10,
    EMERGENCY: 0.10,
    OBSTRICS: 0.10,
    PEDIATRICS: 0.10,
    OTHER: 0.05,
  },
  enableVitalSigns: true,
  enableProcedures: true,
  enableDetailedCharges: true,
};

/**
 * 创建 demo 命令
 */
export function demoCommand(): Command {
  const cmd = new Command('demo')
    .description('演示模式：一键生成数据 → 分析 → 生成报告')
    .option('-n, --count <number>', '生成的患者数量', '5')
    .option('-o, --output <directory>', '输出目录', './data/demo')
    .option('--skip-llm', '跳过 LLM 报告生成（快速演示）')
    .action(async (options) => {
      // 清屏并打印标题
      console.clear();
      printTitle('医保结算时间旅行分析器');

      console.log(chalk.cyan('\n[演示模式] 开始一键演示...\n'));

      const count = parseInt(options.count, 10) || 5;
      const outputDir = options.output;
      const skipLlm = options.skipLlm;

      // 创建输出目录
      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
      }

      // 步骤 1: 生成数据
      printDemoStep(1, 3, '生成模拟数据...');
      const config: MockDataConfig = {
        ...DEFAULT_CONFIG,
        patientCount: count,
        normalRatio: 0.8,
      };
      const generator = new MockDataGenerator(config);
      generator.initialize();
      const patients = generator.generateAllPatients();

      const mockDataPath = path.join(outputDir, 'mock_data.json');
      const exportedData: ExportedData = {
        version: '1.0.0',
        exportedAt: new Date().toISOString(),
        records: patients,
        metadata: {
          source: 'medicare-time-travel-analyzer',
          patientCount: count,
        },
      };
      fs.writeFileSync(mockDataPath, JSON.stringify(exportedData, null, 2));
      printSuccess(`  已生成 ${patients.length} 个患者记录`);

      // 步骤 2: 分析数据
      printDemoStep(2, 3, '运行规则引擎分析...');
      const ruleEngine = new RuleEngine();
      ruleEngine.registerRule(RuleFactory.createCostInversionRule());
      ruleEngine.registerRule(RuleFactory.createDiagnosisTreatmentMatchRule());
      ruleEngine.registerRule(RuleFactory.createTimeOrderRule());
      ruleEngine.registerRule(RuleFactory.createTimeJumpRule());

      const results: PatientAnalysisResult[] = [];
      for (const patient of patients) {
        const executionResults = ruleEngine
          .getRegisteredRules()
          .map((rule) => ruleEngine.executeRule(rule, patient));
        const analysisResult = ruleEngine.toPatientAnalysisResult(
          patient.recordId,
          executionResults
        );
        results.push(analysisResult);
      }

      const analysisResultForDemo: AnalysisResult = {
        reportId: `DEMO_${Date.now()}`,
        analyzeTime: new Date().toISOString(),
        totalPatients: patients.length,
        summary: {
          totalRecords: patients.length,
          highRiskCount: results.filter((r) => r.riskLevel === 'HIGH').length,
          mediumRiskCount: results.filter((r) => r.riskLevel === 'MEDIUM').length,
          lowRiskCount: results.filter((r) => r.riskLevel === 'LOW').length,
          validRecords: results.filter((r) => r.isValid).length,
          invalidRecords: results.filter((r) => !r.isValid).length,
          highRiskPatients: results
            .filter((r) => r.riskLevel === 'HIGH')
            .map((r) => r.patientId),
        },
        patientResults: results,
        rulesTriggered: ruleEngine.getRegisteredRules().map((r) => r.name),
      };

      const analysisPath = path.join(outputDir, 'analysis_result.json');
      fs.writeFileSync(analysisPath, JSON.stringify(analysisResultForDemo, null, 2));
      printSuccess(
        `  分析完成: ${results.filter((r) => !r.isValid).length} 个异常`
      );

      // 步骤 3: 生成报告
      if (!skipLlm) {
        printDemoStep(3, 3, '生成 LLM 分析报告...');
        console.log(
          chalk.yellow(
            '  注意: LLM 需要配置 API key 才能生成真实报告'
          )
        );
        console.log(
          chalk.yellow('  请设置 LLM_API_KEY 环境变量')
        );

        const report = {
          reportId: analysisResultForDemo.reportId,
          generatedAt: new Date().toISOString(),
          summary: analysisResultForDemo.summary,
          notes: 'LLM 未启用，使用模拟数据。设置 LLM_API_KEY 环境变量可生成真实报告。',
          patientReports: results.map((r) => ({
            patientId: r.patientId,
            riskScore: r.overallRiskScore,
            riskLevel: r.riskLevel,
            suggestions: r.overallRiskScore > 0 ? ['建议人工复核'] : [],
          })),
        };

        const reportPath = path.join(outputDir, 'report.json');
        fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
        printSuccess('  报告已生成');
      } else {
        console.log(
          chalk.blue('\n[步骤 3/3] 跳过 LLM 报告生成 (--skip-llm)')
        );
      }

      // 最终摘要
      console.log('\n');
      printDemoComplete(outputDir, analysisResultForDemo, skipLlm);
    });

  return cmd;
}

/**
 * 打印演示步骤
 */
function printDemoStep(current: number, total: number, message: string): void {
  console.clear();
  printTitle('医保结算时间旅行分析器');
  console.log(chalk.cyan('\n[演示模式] 开始一键演示...\n'));

  console.log(chalk.cyan.bold(`\n步骤 ${current}/${total}:`));
  console.log(chalk.gray('-'.repeat(40)));
  console.log(message);
}

/**
 * 打印演示完成信息
 */
function printDemoComplete(
  outputDir: string,
  result: AnalysisResult,
  skipLlm: boolean
): void {
  // 风险分布
  console.log('\n' + chalk.cyan.bold('='.repeat(50)));
  console.log(chalk.cyan.bold('演示完成！'));
  console.log(chalk.cyan.bold('='.repeat(50)));

  console.log('\n' + chalk.cyan('输出目录:'));
  console.log(`  ${outputDir}/`);
  console.log(`  ├─ mock_data.json     (模拟数据)`);
  console.log(`  ├─ analysis_result.json (分析结果)`);
  if (!skipLlm) {
    console.log(`  └─ report.json        (LLM 报告)`);
  } else {
    console.log(`  └─ report.json        (报告 - 未调用 LLM)`);
  }

  console.log('\n' + chalk.cyan('统计:'));
  console.log(chalk.gray('-'.repeat(30)));

  const highCount = result.summary.highRiskCount;
  const mediumCount = result.summary.mediumRiskCount;
  const lowCount = result.summary.lowRiskCount;

  console.log(`  ${Icons.ERROR} 高风险患者: ${getRiskColor(85)(highCount.toString())}`);
  console.log(`  ${Icons.WARNING} 中风险患者: ${getRiskColor(55)(mediumCount.toString())}`);
  console.log(`  ${Icons.CHECK} 低风险患者: ${getRiskColor(20)(lowCount.toString())}`);

  console.log('\n' + chalk.gray('='.repeat(50)));
  console.log(
    chalk.green('使用以下命令查看结果:')
  );
  console.log(`  cat ${outputDir}/analysis_result.json`);
  if (!skipLlm) {
    console.log(`  cat ${outputDir}/report.json`);
  }
  console.log(chalk.gray('='.repeat(50)) + '\n');
}
