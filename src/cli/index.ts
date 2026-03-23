/**
 * 医保结算时间旅行分析器 - CLI 入口
 * 支持命令：generate（生成模拟数据）、analyze（分析数据）、report（生成报告）、demo（演示模式）
 */

import { Command } from 'commander';
import * as figlet from 'figlet';
import chalk from 'chalk';
import fs from 'fs';
import path from 'path';

import { generateCommand } from './commands/generate';
import { analyzeCommand } from './commands/analyze';
import { reportCommand } from './commands/report';
import { demoCommand } from './commands/demo';

/**
 * 打印 ASCII 艺术标题
 */
function printTitle(): void {
  console.log(
    chalk.cyan(
      figlet.textSync('Medicare\nTime Travel\nAnalyzer', {
        font: 'Standard',
        horizontalLayout: 'default',
        verticalLayout: 'default',
        width: 80,
        whitespaceBreak: true,
      })
    )
  );
  console.log(chalk.gray('  医保结算时间旅行分析器'));
  console.log(chalk.gray('  检测 DRG/DIP 结算中的时间逻辑冲突\n'));
}

/**
 * 初始化 CLI
 */
function initCLI(): void {
  const program = new Command();

  // 获取版本信息
  const packageJsonPath = path.join(__dirname, '../..', 'package.json');
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));

  program
    .name('medicare-time-travel-analyzer')
    .description('医保结算时间旅行分析器 - 检测 DRG/DIP 结算中的时间逻辑冲突')
    .version(packageJson.version);

  // 打印标题
  program.hook('preAction', () => {
    printTitle();
  });

  // 添加子命令
  program.addCommand(generateCommand());
  program.addCommand(analyzeCommand());
  program.addCommand(reportCommand());
  program.addCommand(demoCommand());

  // 解析命令行参数
  program.parse(process.argv);

  // 如果没有提供命令，显示帮助
  if (!process.argv.slice(2).length) {
    program.outputHelp();
    console.log(chalk.cyan('\n用法示例:'));
    console.log('  medicare-time-travel-analyzer generate -n 10'); // 生成 10 个患者数据
    console.log('  medicare-time-travel-analyzer analyze -i ./data/mock/data.json'); // 分析数据
    console.log('  medicare-time-travel-analyzer report -i ./data/output/analysis_result.json'); // 生成报告
    console.log('  medicare-time-travel-analyzer demo -n 5'); // 演示完整流程
  }
}

// 初始化 CLI
initCLI();
