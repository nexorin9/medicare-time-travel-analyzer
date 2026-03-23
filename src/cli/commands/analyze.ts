/**
 * CLI analyze 命令
 * 运行规则引擎分析医保结算数据
 */

import { Command } from 'commander';
import chalk from 'chalk';
import fs from 'fs';
import path from 'path';

import { RuleEngine, RuleFactory } from '../../core/RuleEngine';
import { AnalysisResult, ExportedData, PatientAnalysisResult } from '../../core/models';
import { createSpinner } from '../progress';
import { printTitle, printSubtitle, printSuccess, Icons } from '../colors';

/**
 * 创建 analyze 命令
 */
export function analyzeCommand(): Command {
  const cmd = new Command('analyze')
    .description('分析医保结算数据，运行规则引擎检测异常')
    .requiredOption('-i, --input <file>', '输入数据文件路径')
    .option('-o, --output <file>', '输出分析结果文件路径', './data/output/analysis_result.json')
    .option('--quiet', '静默模式，仅输出摘要')
    .action(async (options) => {
      // 清屏并打印标题
      console.clear();
      printTitle('医保结算时间旅行分析器');

      console.log(chalk.cyan('\n[分析模式] 开始分析数据...\n'));

      try {
        const inputPath = options.input;

        // 验证输入文件
        if (!fs.existsSync(inputPath)) {
          console.error(chalk.red(`${Icons.ERROR} 输入文件不存在: ${inputPath}`));
          process.exit(1);
        }

        // 读取输入数据
        const rawData = fs.readFileSync(inputPath, 'utf-8');
        const data: ExportedData = JSON.parse(rawData);

        printSubtitle('分析配置');
        console.log(`  数据文件: ${inputPath}`);
        console.log(`  患者数量: ${chalk.blue(data.records.length)}`);
        console.log(`  输出文件: ${chalk.blue(options.output)}`);

        // 初始化规则引擎
        printSubtitle('步骤 1/2: 初始化规则引擎');
        const initSpinner = createSpinner('正在加载规则...');
        initSpinner.start();
        await new Promise((resolve) => setTimeout(resolve, 500));

        const ruleEngine = new RuleEngine();
        ruleEngine.registerRule(RuleFactory.createCostInversionRule());
        ruleEngine.registerRule(RuleFactory.createDiagnosisTreatmentMatchRule());
        ruleEngine.registerRule(RuleFactory.createTimeOrderRule());
        ruleEngine.registerRule(RuleFactory.createTimeJumpRule());

        initSpinner.succeed(`已加载 ${ruleEngine.getRegisteredRules().length} 个规则`);

        // 运行分析
        printSubtitle('步骤 2/2: 运行规则分析');
        const results: PatientAnalysisResult[] = [];
        const rules = ruleEngine.getRegisteredRules();

        // 创建简单的进度显示
        const totalPatients = data.records.length;
        console.log(`\n  开始分析 ${totalPatients} 个患者数据...\n`);

        for (let i = 0; i < data.records.length; i++) {
          const patient = data.records[i];

          // 执行所有规则
          const executionResults = rules.map((rule) =>
            ruleEngine.executeRule(rule, patient)
          );

          // 转换为分析结果
          const analysisResult = ruleEngine.toPatientAnalysisResult(
            patient.recordId,
            executionResults
          );
          results.push(analysisResult);

          // 更新进度
          if (!options.quiet && (i + 1) % Math.ceil(data.records.length / 5) === 0) {
            const failedCount = executionResults.filter((r) => !r.passed).length;
            console.log(
              `  ${Icons.ARROW} 分析进度: ${i + 1}/${totalPatients} (${Math.round(
                ((i + 1) / totalPatients) * 100
              )}%) | 患者ID: ${patient.patientInfo.patientId} | 异常数: ${failedCount}/${rules.length}`
            );
          }
        }

        // 生成综合分析结果
        const analysisResult: AnalysisResult = {
          reportId: `ANALYSIS_${Date.now()}`,
          analyzeTime: new Date().toISOString(),
          totalPatients: data.records.length,
          summary: {
            totalRecords: data.records.length,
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
          rulesTriggered: rules.map((r) => r.name),
        };

        // 保存结果
        const outputPath = options.output;
        const outputDir = path.dirname(outputPath);
        if (!fs.existsSync(outputDir)) {
          fs.mkdirSync(outputDir, { recursive: true });
        }

        fs.writeFileSync(outputPath, JSON.stringify(analysisResult, null, 2));

        // 输出摘要
        console.log('\n');
        printTitle('分析摘要');

        // 风险分布
        console.log('\n' + chalk.cyan.bold('风险分布 ( Risk Distribution )'));
        console.log(chalk.gray('-'.repeat(40)));

        const highCount = analysisResult.summary.highRiskCount;
        const mediumCount = analysisResult.summary.mediumRiskCount;
        const lowCount = analysisResult.summary.lowRiskCount;

        // 风险条形图
        const maxCount = Math.max(highCount, mediumCount, lowCount, 1);
        const barWidth = 20;

        console.log(
          `${Icons.ERROR} 高风险  ${'█'.repeat(Math.round((highCount / maxCount) * barWidth))}${' '.repeat(barWidth - Math.round((highCount / maxCount) * barWidth))} ${chalk.red(
            highCount
          )}`
        );
        console.log(
          `${Icons.WARNING} 中风险  ${'█'.repeat(Math.round((mediumCount / maxCount) * barWidth))}${' '.repeat(barWidth - Math.round((mediumCount / maxCount) * barWidth))} ${chalk.yellow(
            mediumCount
          )}`
        );
        console.log(
          `${Icons.CHECK} 低风险  ${'█'.repeat(Math.round((lowCount / maxCount) * barWidth))}${' '.repeat(barWidth - Math.round((lowCount / maxCount) * barWidth))} ${chalk.green(
            lowCount
          )}`
        );

        // 关键指标
        console.log('\n' + chalk.cyan.bold('关键指标 ( Key Metrics )'));
        console.log(chalk.gray('-'.repeat(40)));
        console.log(`  总患者数:     ${chalk.blue(data.records.length)}`);
        console.log(`  有效记录:     ${chalk.green(analysisResult.summary.validRecords)}`);
        console.log(`  异常记录:     ${chalk.red(analysisResult.summary.invalidRecords)}`);
        console.log(
          `  异常率:       ${chalk.yellow(
            ((analysisResult.summary.invalidRecords / data.records.length) * 100).toFixed(2)
          )}%`
        );

        // 高风险患者列表
        if (highCount > 0) {
          console.log('\n' + chalk.cyan.bold('高风险患者 ( High Risk Patients )'));
          console.log(chalk.gray('-'.repeat(40)));
          analysisResult.summary.highRiskPatients.forEach((pid, idx) => {
            console.log(`  ${idx + 1}. ${chalk.red(pid)}`);
          });
        }

        console.log('\n' + chalk.gray('='.repeat(50)));
        printSuccess(`分析完成！结果已保存到: ${outputPath}`);
        console.log(chalk.gray('='.repeat(50)) + '\n');
      } catch (error) {
        console.error(chalk.red(`[ERROR] 数据分析失败: ${error}`));
        process.exit(1);
      }
    });

  return cmd;
}
