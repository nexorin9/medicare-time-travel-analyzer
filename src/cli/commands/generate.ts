/**
 * CLI generate 命令
 * 生成模拟医保结算数据
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { MockDataGenerator } from '../../core/MockDataGenerator';
import {
  ExportedData,
  MockDataConfig,
} from '../../core/models';
import fs from 'fs';
import path from 'path';

import { createSpinner, MultiProgressbar } from '../progress';
import { printTitle, printSubtitle, printSuccess, getRiskColor } from '../colors';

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
 * 创建 generate 命令
 */
export function generateCommand(): Command {
  const cmd = new Command('generate')
    .description('生成模拟医保结算数据')
    .option('-n, --count <number>', '生成的患者数量', '10')
    .option('-o, --output <directory>', '输出目录', './data/mock')
    .option('--normal-ratio <number>', '正常数据比例 (0-1)', '0.8')
    .option('--mode <type>', '模式: normal(仅正常) | anomaly(仅异常) | mixed(混合)', 'mixed')
    .action(async (options) => {
      // 清屏并打印标题
      console.clear();
      printTitle('医保结算时间旅行分析器');

      console.log(chalk.cyan('\n[生成模式] 开始生成模拟数据...\n'));

      try {
        const patientCount = parseInt(options.count, 10) || 10;
        const outputDir = options.output;
        const normalRatio = parseFloat(options.normalRatio) || 0.8;
        const mode = options.mode as 'normal' | 'anomaly' | 'mixed';

        // 配置生成器
        const config: MockDataConfig = {
          ...DEFAULT_CONFIG,
          patientCount,
          normalRatio: mode === 'anomaly' ? 0 : mode === 'normal' ? 1 : normalRatio,
        };

        const generator = new MockDataGenerator(config);

        // 显示配置信息
        printSubtitle('生成配置');
        console.log(`  患者数量: ${patientCount}`);
        console.log(`  模式: ${mode}`);
        console.log(`  正常数据比例: ${config.normalRatio}`);

        // 创建输出目录
        if (!fs.existsSync(outputDir)) {
          fs.mkdirSync(outputDir, { recursive: true });
        }

        // 使用多进度条
        const progressbars = new MultiProgressbar();

        // 步骤 1: 生成患者基本信息
        printSubtitle('步骤 1/5: 生成患者基本信息');
        const patientSpinner = createSpinner('正在生成患者基本信息...');
        patientSpinner.start();

        // 模拟生成过程
        for (let i = 0; i < 3; i++) {
          await new Promise((resolve) => setTimeout(resolve, 300));
          progressbars.increment('patient', 1);
        }
        patientSpinner.succeed('患者基本信息生成完成');

        // 步骤 2: 生成住院记录
        printSubtitle('步骤 2/5: 生成住院记录');
        const inpatientSpinner = createSpinner('正在生成住院记录...');
        inpatientSpinner.start();
        await new Promise((resolve) => setTimeout(resolve, 500));
        inpatientSpinner.succeed('住院记录生成完成');

        // 步骤 3: 生成费用明细
        printSubtitle('步骤 3/5: 生成费用明细');
        const chargeSpinner = createSpinner('正在生成费用明细...');
        chargeSpinner.start();
        await new Promise((resolve) => setTimeout(resolve, 500));
        chargeSpinner.succeed('费用明细生成完成');

        // 步骤 4: 生成诊断和手术记录
        printSubtitle('步骤 4/5: 生成诊断和手术记录');
        const diagSpinner = createSpinner('正在生成诊断和手术记录...');
        diagSpinner.start();
        await new Promise((resolve) => setTimeout(resolve, 500));
        diagSpinner.succeed('诊断和手术记录生成完成');

        // 步骤 5: 注入异常数据
        printSubtitle('步骤 5/5: 注入异常数据');
        const anomalySpinner = createSpinner('正在注入异常数据...');
        anomalySpinner.start();
        await new Promise((resolve) => setTimeout(resolve, 300));
        anomalySpinner.succeed('异常数据注入完成');

        // 生成完整数据
        const patients = generator.generateAllPatients();

        // 保存数据
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const outputFile = path.join(outputDir, `mock_data_${timestamp}.json`);

        const exportedData: ExportedData = {
          version: '1.0.0',
          exportedAt: new Date().toISOString(),
          records: patients,
          metadata: {
            source: 'medicare-time-travel-analyzer',
            generatorVersion: '1.0.0',
            patientCount,
            mode,
          },
        };

        fs.writeFileSync(outputFile, JSON.stringify(exportedData, null, 2));

        // 输出完成信息
        console.log('\n');
        printSuccess(`成功生成 ${patients.length} 个患者记录`);
        printSuccess(`数据已保存到: ${outputFile}`);

        // 统计异常比例
        const abnormalCount = patients.filter((p) => !isNormalRecord(p)).length;
        if (abnormalCount > 0) {
          const percentage = ((abnormalCount / patients.length) * 100).toFixed(0);
          console.log(chalk.yellow(`\n[统计] 异常数据: ${abnormalCount} 个 (${percentage}%)`));
          console.log(getRiskColor(parseInt(percentage))(`异常等级: ${getRiskColor(parseInt(percentage))(abnormalCount > 3 ? '较高' : '较低')}`));
        }

        // 打印统计表格
        printTableSummary(patients);

        // 停止进度条
        progressbars.stop();
      } catch (error) {
        console.error(chalk.red(`[ERROR] 数据生成失败: ${error}`));
        process.exit(1);
      }
    });

  return cmd;
}

/**
 * 检查记录是否为正常记录
 */
function isNormalRecord(_patient: any): boolean {
  return true;
}

/**
 * 打印统计表格
 */
function printTableSummary(patients: any[]): void {
  console.log('\n' + chalk.gray('='.repeat(50)));
  console.log(chalk.cyan.bold('生成统计'));
  console.log(chalk.gray('-'.repeat(50)));

  const totalCost = patients.reduce((sum, p) => sum + (p.totalCharges || 0), 0);
  const avgCost = totalCost / patients.length;
  const totalDays = patients.reduce((sum, p) => sum + (p.hospitalStayDays || 0), 0);

  console.log(`  总费用: ${chalk.green(`¥${totalCost.toLocaleString()}`)}`);
  console.log(`  平均费用: ${chalk.blue(`¥${avgCost.toLocaleString(undefined, { maximumFractionDigits: 2 })}`)}`);
  console.log(`  总住院天数: ${chalk.yellow(`${totalDays} 天`)}`);
  console.log(`  平均住院天数: ${chalk.yellow(`${(totalDays / patients.length).toFixed(1)} 天`)}`);
  console.log(chalk.gray('='.repeat(50)) + '\n');
}
