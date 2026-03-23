/**
 * 配置管理模块
 * 负责加载、验证和提供应用配置
 */

import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

/**
 * 规则引擎配置
 */
interface TimeLogicConfig {
  enabled: boolean;
  multiplier?: number;
  timeWindowDays?: number;
}

interface DiagnosisPostponementConfig {
  enabled: boolean;
  severityThreshold?: number;
}

interface TimeTravelJumpConfig {
  enabled: boolean;
  allowNegativeIntervalSeconds?: number;
}

interface RulesConfig {
  timeLogic: {
    costInversion: TimeLogicConfig;
    diagnosisPostponement: DiagnosisPostponementConfig;
    timeTravelJump: TimeTravelJumpConfig;
  };
  diagnosisTreatmentMatch: {
    enabled: boolean;
    minMatchScore?: number;
  };
}

/**
 * 风险评分配置
 */
interface RiskScoringConfig {
  weights: {
    timeAnomalies: number;
    logicContradictions: number;
    llmAssessment: number;
  };
  thresholds: {
    low: number;
    medium: number;
  };
}

/**
 * LLM 配置
 */
interface LLMConfig {
  defaultModel: string;
  maxRetries: number;
  timeoutSeconds: number;
  [key: string]: any;
}

/**
 * 主配置接口
 */
export interface AppConfig {
  rules: RulesConfig;
  riskScoring: RiskScoringConfig;
  llm: LLMConfig;
  logLevel?: 'debug' | 'info' | 'warn' | 'error';
  outputDir?: string;
}

/**
 * 环境变量配置
 */
export interface EnvConfig {
  // OpenAI
  OPENAI_API_KEY?: string;
  OPENAI_MODEL?: string;

  // 腾讯云
  TENCENT_CLOUD_SECRET_ID?: string;
  TENCENT_CLOUD_SECRET_KEY?: string;
  TENCENT_CLOUD_MODEL?: string;

  // 阿里云
  ALIBABA_CLOUD_ACCESS_KEY_ID?: string;
  ALIBABA_CLOUD_ACCESS_KEY_SECRET?: string;
  ALIBABA_CLOUD_MODEL?: string;

  // 通义千问
  QWEN_API_BASE_URL?: string;
  QWEN_API_KEY?: string;

  // 工具配置
  LOG_LEVEL?: string;
  OUTPUT_DIR?: string;
}

/**
 * 配置加载器
 */
export class ConfigLoader {
  private _config: AppConfig;
  private _envConfig: EnvConfig;

  constructor() {
    this._config = this.loadConfigFile();
    this._envConfig = this.loadEnvConfig();
    this.validateConfig();
  }

  /**
   * 从 config.json 加载配置
   */
  private loadConfigFile(): AppConfig {
    const configPath = path.join(__dirname, '..', '..', 'config.json');

    if (!fs.existsSync(configPath)) {
      console.warn('配置文件 config.json 不存在，使用默认配置');
      return this.getDefaultConfig();
    }

    try {
      const content = fs.readFileSync(configPath, 'utf-8');
      const config = JSON.parse(content) as AppConfig;

      // 合并默认值
      return this.mergeWithDefaults(config);
    } catch (error) {
      console.warn('配置文件解析失败，使用默认配置', error);
      return this.getDefaultConfig();
    }
  }

  /**
   * 从 .env 加载环境变量
   */
  private loadEnvConfig(): EnvConfig {
    const envPath = path.join(__dirname, '..', '..', '.env');

    if (!fs.existsSync(envPath)) {
      console.warn('.env 文件不存在，请参考 .env.example 创建');
      return {};
    }

    try {
      const content = fs.readFileSync(envPath, 'utf-8');
      const env: EnvConfig = {};

      content.split('\n').forEach(line => {
        line = line.trim();
        if (!line || line.startsWith('#')) return;

        const [key, ...valueParts] = line.split('=');
        if (key && valueParts.length > 0) {
          (env as Record<string, string>)[key.trim()] = valueParts.join('=').trim();
        }
      });

      return env;
    } catch (error) {
      console.warn('.env 文件读取失败', error);
      return {};
    }
  }

  /**
   * 获取默认配置
   */
  private getDefaultConfig(): AppConfig {
    return {
      rules: {
        timeLogic: {
          costInversion: {
            enabled: true,
            multiplier: 1.5,
            timeWindowDays: 3,
          },
          diagnosisPostponement: {
            enabled: true,
            severityThreshold: 0.7,
          },
          timeTravelJump: {
            enabled: true,
            allowNegativeIntervalSeconds: 0,
          },
        },
        diagnosisTreatmentMatch: {
          enabled: true,
          minMatchScore: 0.6,
        },
      },
      riskScoring: {
        weights: {
          timeAnomalies: 0.4,
          logicContradictions: 0.3,
          llmAssessment: 0.3,
        },
        thresholds: {
          low: 40,
          medium: 70,
        },
      },
      llm: {
        defaultModel: 'gpt-4',
        maxRetries: 3,
        timeoutSeconds: 30,
      },
    };
  }

  /**
   * 合并用户配置与默认配置
   */
  private mergeWithDefaults(userConfig: AppConfig): AppConfig {
    const defaults = this.getDefaultConfig();

    return {
      rules: {
        timeLogic: {
          costInversion: {
            ...defaults.rules.timeLogic.costInversion,
            ...userConfig.rules.timeLogic.costInversion,
          },
          diagnosisPostponement: {
            ...defaults.rules.timeLogic.diagnosisPostponement,
            ...userConfig.rules.timeLogic.diagnosisPostponement,
          },
          timeTravelJump: {
            ...defaults.rules.timeLogic.timeTravelJump,
            ...userConfig.rules.timeLogic.timeTravelJump,
          },
        },
        diagnosisTreatmentMatch: {
          ...defaults.rules.diagnosisTreatmentMatch,
          ...userConfig.rules.diagnosisTreatmentMatch,
        },
      },
      riskScoring: {
        weights: {
          ...defaults.riskScoring.weights,
          ...userConfig.riskScoring.weights,
        },
        thresholds: {
          ...defaults.riskScoring.thresholds,
          ...userConfig.riskScoring.thresholds,
        },
      },
      llm: {
        ...defaults.llm,
        ...userConfig.llm,
      },
    };
  }

  /**
   * 配置验证
   */
  private validateConfig(): void {
    const errors: string[] = [];

    // 验证权重和为1
    const { weights } = this._config.riskScoring;
    const weightSum = weights.timeAnomalies + weights.logicContradictions + weights.llmAssessment;
    if (Math.abs(weightSum - 1.0) > 0.01) {
      errors.push(`风险评分权重之和应为 1.0，当前为 ${weightSum}`);
    }

    // 验证阈值顺序
    if (this._config.riskScoring.thresholds.low >= this._config.riskScoring.thresholds.medium) {
      errors.push('风险阈值设置错误：low 应小于 medium');
    }

    // 验证 LLM 重试次数
    if (this._config.llm.maxRetries < 0) {
      errors.push('LLM 最大重试次数不能为负数');
    }

    // 验证匹配分数范围
    if (
      this._config.rules.diagnosisTreatmentMatch.minMatchScore! < 0 ||
      this._config.rules.diagnosisTreatmentMatch.minMatchScore! > 1
    ) {
      errors.push('诊断-治疗匹配度阈值应在 0-1 之间');
    }

    if (errors.length > 0) {
      console.warn('配置验证警告：');
      errors.forEach(err => console.warn(`  - ${err}`));
    }
  }

  /**
   * 获取主配置
   */
  public getConfig(): AppConfig {
    return this._config;
  }

  /**
   * 获取规则引擎配置
   */
  public getRulesConfig(): RulesConfig {
    return this._config.rules;
  }

  /**
   * 获取风险评分配置
   */
  public getRiskScoringConfig(): RiskScoringConfig {
    return this._config.riskScoring;
  }

  /**
   * 获取 LLM 配置
   */
  public getLLMConfig(): LLMConfig {
    return this._config.llm;
  }

  /**
   * 获取环境变量配置
   */
  public getEnvConfig(): EnvConfig {
    return this._envConfig;
  }

  /**
   * 检查是否配置了 OpenAI API Key
   */
  public hasOpenAIApiKey(): boolean {
    return !!this._envConfig.OPENAI_API_KEY;
  }

  /**
   * 检查是否配置了任何 LLM API Key
   */
  public hasAnyLLMApiKey(): boolean {
    return (
      !!this._envConfig.OPENAI_API_KEY ||
      (!!this._envConfig.TENCENT_CLOUD_SECRET_ID && !!this._envConfig.TENCENT_CLOUD_SECRET_KEY) ||
      (!!this._envConfig.ALIBABA_CLOUD_ACCESS_KEY_ID && !!this._envConfig.ALIBABA_CLOUD_ACCESS_KEY_SECRET) ||
      !!this._envConfig.QWEN_API_KEY
    );
  }

  /**
   * 获取输出目录
   */
  public getOutputDir(): string {
    return this._envConfig.OUTPUT_DIR || 'data/output';
  }

  /**
   * 获取日志级别
   */
  public getLogLevel(): 'debug' | 'info' | 'warn' | 'error' {
    const level = this._envConfig.LOG_LEVEL || this._config.logLevel || 'info';
    return level as 'debug' | 'info' | 'warn' | 'error';
  }
}

/**
 * 全局配置实例
 */
const configLoader = new ConfigLoader();

export default configLoader;
