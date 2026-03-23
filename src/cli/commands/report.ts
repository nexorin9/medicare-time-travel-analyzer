/**
 * CLI report 命令
 * 生成患者时间旅行分析报告
 */

import { Command } from 'commander';
import chalk from 'chalk';
import fs from 'fs';
import path from 'path';

import { AnalysisResult } from '../../core/models';
import { createSpinner } from '../progress';
import { printTitle, printSubtitle, printSuccess, getRiskColor, Icons } from '../colors';

/**
 * 创建 report 命令
 */
export function reportCommand(): Command {
  const cmd = new Command('report')
    .description('生成患者时间旅行分析报告（LLM 驱动）')
    .requiredOption('-i, --input <file>', '输入分析结果文件路径')
    .option('-o, --output <file>', '输出报告文件路径', './data/output/report.json')
    .option('--provider <provider>', 'LLM 提供商: openai | anthropic | zhipu | dashscope', 'openai')
    .option('--llm-output <file>', 'LLM 原始输出文件路径（可选）')
    .action(async (options) => {
      // 清屏并打印标题
      console.clear();
      printTitle('医保结算时间旅行分析器');

      console.log(chalk.cyan('\n[报告模式] 开始生成分析报告...\n'));

      try {
        const inputPath = options.input;

        // 验证输入文件
        if (!fs.existsSync(inputPath)) {
          console.error(
            chalk.red(`${Icons.ERROR} 输入文件不存在: ${inputPath}`)
          );
          process.exit(1);
        }

        // 读取分析结果
        const analysisResult: AnalysisResult = JSON.parse(
          fs.readFileSync(inputPath, 'utf-8')
        );

        printSubtitle('报告配置');
        console.log(`  分析文件: ${inputPath}`);
        console.log(`  患者数量: ${chalk.blue(analysisResult.totalPatients)}`);
        console.log(`  输出文件: ${chalk.blue(options.output)}`);
        console.log(`  LLM 提供商: ${chalk.yellow(options.provider)}`);

        // 检查是否需要 LLM
        const hasLlmOutput = !!options.llmOutput;
        if (!hasLlmOutput) {
          console.log(
            chalk.yellow(
              '\n  注意: 未提供 LLM API key，将生成模拟报告\n  请设置 LLM_API_KEY 环境变量以生成真实报告'
            )
          );
        }

        // 生成报告
        printSubtitle('生成报告');

        const reportSpinner = createSpinner('正在生成报告...');
        reportSpinner.start();
        await new Promise((resolve) => setTimeout(resolve, 800));

        const reports: any[] = [];
        for (let i = 0; i < analysisResult.patientResults.length; i++) {
          const patientResult = analysisResult.patientResults[i];

          // 模拟 LLM 分析结果
          const simulatedLlmResult = {
            analysisId: `analysis_${Date.now()}_${i}`,
            patientId: patientResult.patientId,
            analysisTime: new Date().toISOString(),
            summary: '未调用真实 LLM，使用模拟数据',
            suspiciousPoints: [],
            illicitPatterns: [],
            suggestions: [
              '建议人工复核异常患者的数据',
              '核查费用明细与诊断的匹配度',
            ],
            riskScore: patientResult.overallRiskScore,
            riskLevel: patientResult.riskLevel,
            confidence: 0.85,
          };

          reports.push({
            patientId: patientResult.patientId,
            riskScore: patientResult.overallRiskScore,
            riskLevel: patientResult.riskLevel,
            ruleViolations: patientResult.ruleViolations.length,
            llmSummary: simulatedLlmResult.summary,
            suggestions: simulatedLlmResult.suggestions,
          });
        }

        // 生成综合报告
        const finalReport = {
          reportId: analysisResult.reportId,
          generatedAt: new Date().toISOString(),
          summary: {
            totalPatients: analysisResult.totalPatients,
            highRiskCount: analysisResult.summary.highRiskCount,
            mediumRiskCount: analysisResult.summary.mediumRiskCount,
            lowRiskCount: analysisResult.summary.lowRiskCount,
          },
          patientReports: reports,
          metadata: {
            source: 'medicare-time-travel-analyzer',
            llmProvider: options.provider,
            hasLlmOutput,
          },
        };

        // 保存报告
        const outputPath = options.output;
        const outputDir = path.dirname(outputPath);
        if (!fs.existsSync(outputDir)) {
          fs.mkdirSync(outputDir, { recursive: true });
        }

        fs.writeFileSync(outputPath, JSON.stringify(finalReport, null, 2));
        reportSpinner.succeed('报告生成完成');

        // 输出摘要
        console.log('\n');
        printTitle('报告摘要');

        // 风险分布
        console.log('\n' + chalk.cyan.bold('风险分布 ( Risk Distribution )'));
        console.log(chalk.gray('-'.repeat(50)));

        const highCount = finalReport.summary.highRiskCount;
        const mediumCount = finalReport.summary.mediumRiskCount;
        const lowCount = finalReport.summary.lowRiskCount;

        // 美化的风险条形图
        const maxCount = Math.max(highCount, mediumCount, lowCount, 1);
        const barWidth = 25;

        console.log(
          `  ${Icons.ERROR} 高风险  ${'█'.repeat(Math.round((highCount / maxCount) * barWidth))}`
        );
        console.log(
          `  ${Icons.WARNING} 中风险  ${'█'.repeat(Math.round((mediumCount / maxCount) * barWidth))}`
        );
        console.log(
          `  ${Icons.CHECK} 低风险  ${'█'.repeat(Math.round((lowCount / maxCount) * barWidth))}`
        );

        // 每个患者的报告摘要
        if (reports.length <= 10) {
          console.log('\n' + chalk.cyan.bold('患者报告摘要 ( Patient Reports )'));
          console.log(chalk.gray('-'.repeat(50)));

          reports.forEach((report, idx) => {
            const riskColor = getRiskColor(report.riskScore);
            console.log(
              `\n  ${idx + 1}. 患者: ${report.patientId}`
            );
            console.log(
              `     风险等级: ${riskColor(report.riskLevel)} (得分: ${report.riskScore})`
            );
            console.log(
              `     异常规则: ${report.ruleViolations} 条`
            );
            if (report.suggestions && report.suggestions.length > 0) {
              console.log(`     建议: ${report.suggestions[0]}`);
            }
          });
        } else {
          console.log(
            `\n  输出了 ${reports.length} 个患者的报告，此处仅显示前 10 个`
          );
        }

        console.log('\n' + chalk.gray('='.repeat(50)));
        printSuccess(`报告已保存到: ${outputPath}`);
        console.log(chalk.gray('='.repeat(50)) + '\n');
      } catch (error) {
        console.error(
          chalk.red(`[ERROR] 报告生成失败: ${error}`)
        );
        process.exit(1);
      }
    });

  return cmd;
}
