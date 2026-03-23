/**
 * CLI 颜色主题定义
 */

import chalk from 'chalk';

// 风险等级颜色
export const RiskColor = {
  LOW: chalk.green,        // 绿色 - 低风险
  MEDIUM: chalk.yellow,    // 黄色 - 中风险
  HIGH: chalk.red,         // 红色 - 高风险
};

// 风险等级文本
export const RiskLevel = {
  LOW: '低风险',
  MEDIUM: '中风险',
  HIGH: '高风险',
} as const;

/**
 * 获取风险等级颜色
 */
export function getRiskColor(riskScore: number): any {
  if (riskScore < 40) {
    return RiskColor.LOW;
  } else if (riskScore <= 70) {
    return RiskColor.MEDIUM;
  }
  return RiskColor.HIGH;
}

/**
 * 获取风险等级文本
 */
export function getRiskLevel(riskScore: number): string {
  if (riskScore < 40) {
    return RiskLevel.LOW;
  } else if (riskScore <= 70) {
    return RiskLevel.MEDIUM;
  }
  return RiskLevel.HIGH;
}

// 图标
export const Icons = {
  SUCCESS: '✅',
  WARNING: '⚠️',
  ERROR: '❌',
  INFO: 'ℹ️',
  CHECK: '✓',
  CROSS: '✕',
  ARROW: '→',
  DOT: '•',
  BLOCK: '█',
  EMPTY: '░',
} as const;

// 状态颜色
export const StatusColor = {
  SUCCESS: chalk.green,
  WARNING: chalk.yellow,
  ERROR: chalk.red,
  INFO: chalk.blue,
};

// 格式化函数
export const Format = {
  bold: chalk.bold,
  italic: chalk.italic,
  underline: chalk.underline,
  dim: chalk.dim,
  bgRed: chalk.bgRed,
  bgGreen: chalk.bgGreen,
  bgYellow: chalk.bgYellow,
  bgBlue: chalk.bgBlue,
};

/**
 * 美化输出标题
 */
export function printTitle(text: string): void {
  console.log('\n' + chalk.white(chalk.bold(text)));
  console.log(chalk.gray('-'.repeat(text.length)) + '\n');
}

/**
 * 美化输出子标题
 */
export function printSubtitle(text: string): void {
  console.log('\n' + chalk.cyan(chalk.bold(text)));
  console.log(chalk.gray('-'.repeat(text.length)));
}

/**
 * 打印成功消息
 */
export function printSuccess(message: string): void {
  console.log(`${Icons.SUCCESS}  ${StatusColor.SUCCESS(message)}`);
}

/**
 * 打印警告消息
 */
export function printWarning(message: string): void {
  console.log(`${Icons.WARNING}  ${StatusColor.WARNING(message)}`);
}

/**
 * 打印错误消息
 */
export function printError(message: string): void {
  console.log(`${Icons.ERROR}  ${StatusColor.ERROR(message)}`);
}

/**
 * 打印信息消息
 */
export function printInfo(message: string): void {
  console.log(`${Icons.INFO}  ${StatusColor.INFO(message)}`);
}

/**
 * 打印分隔线
 */
export function printSeparator(char: string = '=', length: number = 60): void {
  console.log(chalk.gray(char.repeat(length)));
}

/**
 * 打印表格标题行
 */
export function printTableHeader(columns: string[]): void {
  const formatted = columns.map(col => chalk.cyan.bold(col));
  console.log(formatted.join('  '));
}

/**
 * 打印表格分割线
 */
export function printTableSeparator(widths: number[]): void {
  const separator = widths.map(w => '-'.repeat(w)).join('-');
  console.log(chalk.gray(separator));
}

/**
 * 打印表格数据行
 */
export function printTableRow(columns: string[]): void {
  console.log(columns.join('  '));
}

/**
 * 高亮显示关键数据
 */
export function highlightData(value: string | number, type: 'risk' | 'cost' | 'count' = 'risk'): any {
  const num = typeof value === 'string' ? parseFloat(value.toString()) : value;

  switch (type) {
    case 'risk':
      return getRiskColor(num);
    case 'cost':
      return num > 10000 ? chalk.red.bold : chalk.green.bold;
    case 'count':
      return num > 5 ? chalk.yellow.bold : chalk.green;
    default:
      return chalk.white;
  }
}
