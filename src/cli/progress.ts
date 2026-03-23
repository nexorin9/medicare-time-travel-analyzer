/**
 * CLI 进度条显示模块
 */

const ora = require('ora');
const cliProgress = require('cli-progress');

/**
 * 创建一个 ora 进度条
 */
export function createSpinner(message: string): any {
  const spinner = ora({
    text: message,
    color: 'cyan',
    spinner: 'dots',
  });
  return spinner;
}

/**
 * 创建一个多进度条
 */
export class MultiProgressbar {
  private progressBar: any;
  private bars: Map<string, any> = new Map();

  constructor() {
    this.progressBar = new cliProgress.MultiBar({
      clearOnComplete: false,
      hideCursor: true,
      format: ' {bar} {percentage}% | {status}',
    });
  }

  /**
   * 创建一个新的进度条
   */
  create(name: string, total: number, status: string = ''): any {
    const bar = this.progressBar.create(total, 0, {
      status,
      name,
    });
    this.bars.set(name, bar);
    return bar;
  }

  /**
   * 更新进度条
   */
  update(name: string, value: number, status?: string): void {
    const bar = this.bars.get(name);
    if (bar) {
      bar.update(value, { status });
    }
  }

  /**
   * 添加总进度
   */
  increment(name: string, amount: number = 1): void {
    const bar = this.bars.get(name);
    if (bar) {
      bar.increment(amount);
    }
  }

  /**
   * 停止所有进度条
   */
  stop(): void {
    this.bars.clear();
    this.progressBar.stop();
  }

  /**
   * 重启进度条
   */
  restart(): void {
    this.bars.clear();
    this.progressBar = new cliProgress.MultiBar({
      clearOnComplete: false,
      hideCursor: true,
      format: ' {bar} {percentage}% | {status}',
    });
  }
}

/**
 * 简单的进度回调类型
 */
export type ProgressCallback = (current: number, total: number, message: string) => void;

/**
 * 创建一个简单的进度回调
 */
export function createProgressCallback(
  _total: number,
  onProgress?: (current: number, total: number) => void
): ProgressCallback {
  return (current: number, total: number, message: string) => {
    const percentage = Math.round((current / total) * 100);
    process.stdout.write(`\r${message} ${percentage}% (${current}/${total})`);
    if (onProgress) {
      onProgress(current, total);
    }
    if (current >= total) {
      process.stdout.write('\n');
    }
  };
}
