/**
 * 医保结算时间旅行分析器 - 风险评分模型
 * 综合时间逻辑异常数量、严重度、LLM 分析结果，计算 overall_risk_score（0-100）
 */

import {
  RuleResult,
  RiskLevel,
  LLMAnalysisResult,
  RiskScoreDetail,
  RiskFactor,
  PatientAnalysisResult,
  AnalysisResult,
} from './models';

// 重新导出：使 RiskScorer 模块可作为完整依赖使用
export type { RiskScoreDetail, RiskFactor } from './models';

/**
 * 风险评分配置
 */
export interface RiskScorerConfig {
  // 时间异常权重
  timeAnomalyWeight: number;
  // 逻辑矛盾权重
  logicInconsistencyWeight: number;
  // LLM 评估权重
  llmAssessmentWeight: number;
  // 评分维度
  thresholds: {
    lowRisk: number;      // 低风险上限
    mediumRisk: number;   // 中风险上限
  };
}

/**
 * 默认风险评分配置
 */
export const DEFAULT_RISK_SCORER_CONFIG: RiskScorerConfig = {
  timeAnomalyWeight: 0.4,
  logicInconsistencyWeight: 0.35,
  llmAssessmentWeight: 0.25,
  thresholds: {
    lowRisk: 40,
    mediumRisk: 70,
  },
};

/**
 * 风险评分维度详情
 */
export interface RiskDimensionScore {
  name: string;
  score: number;
  maxScore: number;
  weight: number;
  factors: RiskFactor[];
  description: string;
}

/**
 * 综合风险评分结果
 */
export interface ComprehensiveRiskScore {
  overallScore: number;                      // 综合评分 (0-100)
  overallLevel: RiskLevel;                   // 综合风险等级
  dimensions: RiskDimensionScore[];          // 各维度评分
  riskScoreDetail: RiskScoreDetail;          // 详细风险评分
  riskFactors: RiskFactor[];                 // 所有风险影响因素
}

/**
 * 规则结果到风险维度的转换
 */
export interface RuleResultDimension {
  name: string;
  category: 'time_anomaly' | 'logic_inconsistency' | 'cost_anomaly';
  score: number;
  maxScore: number;
  weight: number;
  factors: RiskFactor[];
  description: string;
}

/**
 * 风险评分异常
 */
export class RiskScoreError extends Error {
  constructor(message: string, public readonly code?: string) {
    super(message);
    this.name = 'RiskScoreError';
  }
}

/**
 * 风险评分器类
 * 综合时间逻辑异常数量、严重度、LLM 分析结果，计算综合风险评分
 */
export class RiskScorer {
  private config: RiskScorerConfig;

  /**
   * 构造函数
   * @param config 风险评分配置
   */
  constructor(config: RiskScorerConfig = DEFAULT_RISK_SCORER_CONFIG) {
    this.config = {
      ...DEFAULT_RISK_SCORER_CONFIG,
      ...config,
    };
  }

  /**
   * 从规则结果计算风险评分维度
   * @param ruleResults 规则结果列表
   * @returns 风险维度列表
   */
  public computeRuleDimensions(ruleResults: RuleResult[]): RuleResultDimension[] {
    const dimensions: RuleResultDimension[] = [];

    // 分类规则结果
    const timeAnomalyResults: RuleResult[] = [];
    const logicInconsistencyResults: RuleResult[] = [];
    const costAnomalyResults: RuleResult[] = [];

    for (const result of ruleResults) {
      if (!result.passed) {
        // 根据规则ID分类
        const ruleId = result.ruleId || '';
        if (ruleId.includes('TIME') || ruleId.includes('ORDER')) {
          timeAnomalyResults.push(result);
        } else if (ruleId.includes('MATCH') || ruleId.includes('LOGIC')) {
          logicInconsistencyResults.push(result);
        } else if (ruleId.includes('COST') || ruleId.includes('INVERSION')) {
          costAnomalyResults.push(result);
        } else {
          // 默认分类
          timeAnomalyResults.push(result);
        }
      }
    }

    // 计算时间异常维度
    if (timeAnomalyResults.length > 0) {
      dimensions.push(this.computeTimeAnomalyDimension(timeAnomalyResults));
    }

    // 计算逻辑矛盾维度
    if (logicInconsistencyResults.length > 0) {
      dimensions.push(this.computeLogicInconsistencyDimension(logicInconsistencyResults));
    }

    // 计算费用异常维度
    if (costAnomalyResults.length > 0) {
      dimensions.push(this.computeCostAnomalyDimension(costAnomalyResults));
    }

    return dimensions;
  }

  /**
   * 计算时间异常维度
   * @param results 时间相关规则结果
   * @returns 时间异常维度
   */
  private computeTimeAnomalyDimension(results: RuleResult[]): RuleResultDimension {
    let score = 0;
    const factors: RiskFactor[] = [];

    for (const result of results) {
      if (!result.passed) {
        let violationScore = 0;
        switch (result.ruleId) {
          case 'TIME_ORDER_001':
          case 'TIME_JUMP_001':
            violationScore = 100;
            break;
          case 'COST_INVERSION_001':
            violationScore = 80;
            break;
          default:
            violationScore = 50;
        }
        score += violationScore;

        factors.push({
          name: result.ruleId || 'unknown',
          impact: 'NEGATIVE',
          weight: 0.1,
          value: violationScore / 100,
        });
      }
    }

    return {
      name: '时间逻辑异常',
      category: 'time_anomaly',
      score: Math.min(score, 100),
      maxScore: 100,
      weight: this.config.timeAnomalyWeight,
      factors,
      description: '住院时间线合理性评估',
    };
  }

  /**
   * 计算逻辑矛盾维度
   * @param results 逻辑相关规则结果
   * @returns 逻辑矛盾维度
   */
  private computeLogicInconsistencyDimension(results: RuleResult[]): RuleResultDimension {
    let score = 0;
    const factors: RiskFactor[] = [];

    for (const result of results) {
      if (!result.passed) {
        let violationScore = 0;
        switch (result.ruleId) {
          case 'DIAGNOSIS_TREATMENT_001':
          case 'MATCH_001':
            violationScore = 90;
            break;
          case 'DIAGNOSIS_POSTPONEMENT_001':
            violationScore = 85;
            break;
          default:
            violationScore = 60;
        }
        score += violationScore;

        factors.push({
          name: result.ruleId || 'unknown',
          impact: 'NEGATIVE',
          weight: 0.1,
          value: violationScore / 100,
        });
      }
    }

    return {
      name: '逻辑一致性',
      category: 'logic_inconsistency',
      score: Math.min(score, 100),
      maxScore: 100,
      weight: this.config.logicInconsistencyWeight,
      factors,
      description: '诊断-治疗匹配度评估',
    };
  }

  /**
   * 计算费用异常维度
   * @param results 费用相关规则结果
   * @returns 费用异常维度
   */
  private computeCostAnomalyDimension(results: RuleResult[]): RuleResultDimension {
    let score = 0;
    const factors: RiskFactor[] = [];

    for (const result of results) {
      if (!result.passed) {
        let violationScore = 0;
        switch (result.ruleId) {
          case 'COST_INVERSION_001':
            violationScore = 95;
            break;
          default:
            violationScore = 70;
        }
        score += violationScore;

        factors.push({
          name: result.ruleId || 'unknown',
          impact: 'NEGATIVE',
          weight: 0.1,
          value: violationScore / 100,
        });
      }
    }

    return {
      name: '费用模式',
      category: 'cost_anomaly',
      score: Math.min(score, 100),
      maxScore: 100,
      weight: this.config.logicInconsistencyWeight * 0.5, // 费用维度占逻辑维度一部分
      factors,
      description: '费用时间线合理性评估',
    };
  }

  /**
   * 从规则结果计算风险评分
   * @param ruleResults 规则结果列表
   * @returns 风险评分 (0-100)
   */
  public calculateScoreFromRules(ruleResults: RuleResult[]): number {
    if (ruleResults.length === 0) return 0;

    // 计算各维度得分
    const dimensions = this.computeRuleDimensions(ruleResults);

    // 综合评分（加权平均）
    let weightedScore = 0;
    let totalWeight = 0;

    for (const dim of dimensions) {
      const dimensionScore = dim.score;
      const dimensionWeight = dim.weight;

      weightedScore += dimensionScore * dimensionWeight;
      totalWeight += dimensionWeight;
    }

    // 归一化
    if (totalWeight > 0) {
      weightedScore = weightedScore / totalWeight;
    }

    return Math.round(weightedScore * 100) / 100;
  }

  /**
   * 从 LLM 分析结果计算风险评分
   * @param llmResult LLM 分析结果
   * @returns 风险评分 (0-100)
   */
  public calculateScoreFromLLM(llmResult: LLMAnalysisResult): number {
    // 基于 LLM 的可疑点数量和严重度
    const suspiciousPoints = llmResult.suspiciousPoints || [];
    if (suspiciousPoints.length === 0) return 0;

    let score = 0;
    for (const point of suspiciousPoints) {
      // 使用字符串比较以支持可能的 CRITICAL 值
      const severity = point.severity as string;
      switch (severity) {
        case 'LOW':
          score += 10;
          break;
        case 'MEDIUM':
          score += 25;
          break;
        case 'HIGH':
          score += 40;
          break;
        case 'CRITICAL':
          score += 60;
          break;
      }
    }

    // 除以最大可能值归一化（假设最多10个可疑点）
    const maxScore = 10 * 60; // 600
    const normalizedScore = (score / maxScore) * 100;

    return Math.min(Math.round(normalizedScore), 100);
  }

  /**
   * 综合计算风险评分（结合规则引擎和 LLM）
   * @param ruleResults 规则结果
   * @param llmResult LLM 分析结果（可选）
   * @returns 综合风险评分 (0-100)
   */
  public calculateComprehensiveScore(
    ruleResults: RuleResult[],
    llmResult?: LLMAnalysisResult
  ): number {
    // 规则引擎得分
    const ruleScore = this.calculateScoreFromRules(ruleResults);

    // LLM 得分
    const llmScore = llmResult ? this.calculateScoreFromLLM(llmResult) : 0;

    // 加权综合
    const comprehensiveScore =
      ruleScore * (1 - this.config.llmAssessmentWeight) +
      llmScore * this.config.llmAssessmentWeight;

    return Math.round(comprehensiveScore);
  }

  /**
   * 计算详细风险评分
   * @param ruleResults 规则结果
   * @param llmResult LLM 分析结果（可选）
   * @returns 详细风险评分
   */
  public calculateRiskScoreDetail(
    ruleResults: RuleResult[],
    llmResult?: LLMAnalysisResult
  ): RiskScoreDetail {
    // LLM 得分
    const llmScore = llmResult ? this.calculateScoreFromLLM(llmResult) : 0;

    // 计算各维度具体得分
    const dimensions = this.computeRuleDimensions(ruleResults);
    const timeAnomalyScore =
      dimensions.find((d) => d.category === 'time_anomaly')?.score ?? 0;
    const logicInconsistencyScore =
      dimensions.find((d) => d.category === 'logic_inconsistency')?.score ?? 0;

    // 综合评分
    const overallScore = this.calculateComprehensiveScore(ruleResults, llmResult);

    // 风险等级
    const riskLevel = this.mapScoreToLevel(overallScore);

    // 收集所有风险因素
    const allFactors: RiskFactor[] = [];
    for (const dim of dimensions) {
      allFactors.push(...dim.factors);
    }

    // 添加 LLM 相关因素
    if (llmResult && llmResult.suspiciousPoints) {
      for (const point of llmResult.suspiciousPoints) {
        let factorValue = 0;
        // 将 severity 字符串映射为数值
        const severity = point.severity as string;
        if (severity === 'LOW') {
          factorValue = 0.1;
        } else if (severity === 'MEDIUM') {
          factorValue = 0.25;
        } else if (severity === 'HIGH') {
          factorValue = 0.4;
        } else if (severity === 'CRITICAL') {
          factorValue = 0.6;
        }

        allFactors.push({
          name: `LLM_${point.category}`,
          impact: 'NEGATIVE',
          weight: 0.05,
          value: factorValue,
        });
      }
    }

    return {
      overallScore,
      breakdown: {
        timeAnomalyScore,
        logicInconsistencyScore,
        llmAssessmentScore: llmScore,
      },
      riskLevel,
      factors: allFactors,
    };
  }

  /**
   * 映射风险评分到风险等级
   * @param score 风险评分 (0-100)
   * @returns 风险等级
   */
  public mapScoreToLevel(score: number): RiskLevel {
    if (score < this.config.thresholds.lowRisk) return RiskLevel.LOW;
    if (score < this.config.thresholds.mediumRisk) return RiskLevel.MEDIUM;
    return RiskLevel.HIGH;
  }

  /**
   * 从 PatientAnalysisResult 计算综合风险评分
   * @param patientResult 患者分析结果
   * @returns 综合风险评分
   */
  public calculateFromPatientResult(patientResult: PatientAnalysisResult): number {
    return patientResult.overallRiskScore;
  }

  /**
   * 从 AnalysisResult 计算综合风险评分
   * @param analysisResult 分析结果
   * @returns 综合风险评分
   */
  public calculateFromAnalysisResult(analysisResult: AnalysisResult): number {
    if (analysisResult.patientResults.length === 0) return 0;

    const totalScore = analysisResult.patientResults.reduce(
      (sum, result) => sum + result.overallRiskScore,
      0
    );
    return Math.round(totalScore / analysisResult.patientResults.length);
  }

  /**
   * 获取风险评级描述
   * @param level 风险等级
   * @returns 描述文本
   */
  public getRiskLevelDescription(level: RiskLevel): string {
    switch (level) {
      case RiskLevel.LOW:
        return '低风险：数据基本合理，无明显异常';
      case RiskLevel.MEDIUM:
        return '中风险：存在一些需要关注的异常点';
      case RiskLevel.HIGH:
        return '高风险：存在严重异常，需要重点审查';
      default:
        return '未知风险等级';
    }
  }

  /**
   * 获取风险评分详情
   * @param score 风险评分
   * @returns 评分详情
   */
  public getScoreDetail(score: number): RiskScoreDetail {
    return {
      overallScore: score,
      breakdown: {
        timeAnomalyScore: Math.min(score * 0.5, 100),
        logicInconsistencyScore: Math.min(score * 0.4, 100),
        llmAssessmentScore: Math.min(score * 0.3, 100),
      },
      riskLevel: this.mapScoreToLevel(score),
      factors: [],
    };
  }
}

/**
 * 风险评分器工厂类
 * 提供常用风险评分器实例
 */
export class RiskScorerFactory {
  /**
   * 创建标准风险评分器
   */
  public static createStandard(): RiskScorer {
    return new RiskScorer(DEFAULT_RISK_SCORER_CONFIG);
  }

  /**
   * 创建宽松风险评分器（阈值更高）
   */
  public static createLenient(): RiskScorer {
    return new RiskScorer({
      ...DEFAULT_RISK_SCORER_CONFIG,
      thresholds: {
        lowRisk: 50,
        mediumRisk: 80,
      },
    });
  }

  /**
   * 创建严格风险评分器（阈值更低）
   */
  public static createStrict(): RiskScorer {
    return new RiskScorer({
      ...DEFAULT_RISK_SCORER_CONFIG,
      thresholds: {
        lowRisk: 30,
        mediumRisk: 60,
      },
    });
  }
}
