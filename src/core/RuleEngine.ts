/**
 * 医保结算时间旅行分析器 - 规则引擎
 * 支持动态规则注册、规则链执行、规则结果收集
 * 定义规则接口（Rule：name, category, severity, check(patient: PatientRecord)）
 */

import {
  PatientRecord,
  Rule,
  RuleCategory,
  RuleSeverity,
  RuleResult,
  RiskLevel,
  Violation,
  RiskFlag,
  AnalysisResult,
  PatientAnalysisResult,
  AnalysisSummary,
} from './models';
import { createDiagnosisTreatmentMatchRule, DEFAULT_DIAGNOSIS_TREATMENT_MATCH_CONFIG } from './rules/diagnosis-treatment-match.rule';

/**
 * 规则引擎执行结果
 */
export interface RuleExecutionResult {
  ruleId: string;
  ruleName: string;
  passed: boolean;
  message: string;
  severity: RuleSeverity;
  category: RuleCategory;
  details?: Record<string, any>;
  violations?: Violation[];
}

/**
 * 规则引擎运行结果汇总
 */
export interface EngineExecutionSummary {
  totalRules: number;
  passedRules: number;
  failedRules: number;
  highSeverityCount: number;
  mediumSeverityCount: number;
  lowSeverityCount: number;
  executionTimeMs: number;
}

/**
 * 规则引擎类
 * 支持动态规则注册、规则链执行、规则结果收集
 */
export class RuleEngine {
  private rules: Map<string, Rule> = new Map();
  private ruleOrder: string[] = []; // 保持规则注册顺序
  private executionHistory: RuleExecutionResult[] = [];

  /**
   * 注册规则
   * @param rule 规则对象
   */
  public registerRule(rule: Rule): void {
    if (this.rules.has(rule.id)) {
      throw new Error(`规则 ${rule.id} 已存在`);
    }
    this.rules.set(rule.id, rule);
    this.ruleOrder.push(rule.id);
    console.log(`[RuleEngine] 已注册规则: ${rule.name} (${rule.id})`);
  }

  /**
   * 注册多个规则
   * @param rules 规则数组
   */
  public registerRules(rules: Rule[]): void {
    for (const rule of rules) {
      this.registerRule(rule);
    }
  }

  /**
   * 移除规则
   * @param ruleId 规则ID
   */
  public removeRule(ruleId: string): boolean {
    if (this.rules.delete(ruleId)) {
      const index = this.ruleOrder.indexOf(ruleId);
      if (index > -1) {
        this.ruleOrder.splice(index, 1);
      }
      console.log(`[RuleEngine] 已移除规则: ${ruleId}`);
      return true;
    }
    return false;
  }

  /**
   * 获取所有已注册的规则
   * @returns 规则数组
   */
  public getRegisteredRules(): Rule[] {
    return this.ruleOrder.map((id) => this.rules.get(id)!);
  }

  /**
   * 根据类别过滤规则
   * @param category 规则类别
   * @returns 过滤后的规则数组
   */
  public getRulesByCategory(category: RuleCategory): Rule[] {
    return this.getRegisteredRules().filter((rule) => rule.category === category);
  }

  /**
   * 根据严重度过滤规则
   * @param severity 规则严重度
   * @returns 过滤后的规则数组
   */
  public getRulesBySeverity(severity: RuleSeverity): Rule[] {
    return this.getRegisteredRules().filter((rule) => rule.severity === severity);
  }

  /**
   * 执行单个规则
   * @param rule 规则对象
   * @param patient 患者记录
   * @returns 规则执行结果
   */
  public executeRule(rule: Rule, patient: PatientRecord): RuleExecutionResult {
    try {
      const result = rule.check(patient);

      return {
        ruleId: rule.id,
        ruleName: rule.name,
        passed: result.passed,
        message: result.message,
        severity: rule.severity,
        category: rule.category,
        details: result.details,
        violations: result.violations,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : '规则执行异常';
      return {
        ruleId: rule.id,
        ruleName: rule.name,
        passed: false,
        message: `规则执行失败: ${errorMessage}`,
        severity: RuleSeverity.CRITICAL,
        category: rule.category,
        details: { error: errorMessage },
      };
    }
  }

  /**
   * 执行规则并返回结果汇总
   * @param patient 患者记录
   * @returns 执行汇总信息
   */
  public executeAndSummarize(patient: PatientRecord): EngineExecutionSummary {
    const startTime = performance.now();
    this.executionHistory = [];

    const rules = this.getRegisteredRules();
    console.log(`[RuleEngine] 开始执行 ${rules.length} 个规则...`);

    for (const rule of rules) {
      const result = this.executeRule(rule, patient);
      this.executionHistory.push(result);

      const status = result.passed ? '通过' : '未通过';
      console.log(`[RuleEngine] 规则 ${rule.name}: ${status}`);
    }

    const endTime = performance.now();

    const summary: EngineExecutionSummary = {
      totalRules: rules.length,
      passedRules: this.executionHistory.filter((r) => r.passed).length,
      failedRules: this.executionHistory.filter((r) => !r.passed).length,
      highSeverityCount: this.executionHistory.filter((r) => r.severity === RuleSeverity.HIGH).length,
      mediumSeverityCount: this.executionHistory.filter((r) => r.severity === RuleSeverity.MEDIUM).length,
      lowSeverityCount: this.executionHistory.filter((r) => r.severity === RuleSeverity.LOW).length,
      executionTimeMs: endTime - startTime,
    };

    console.log(`[RuleEngine] 执行完成: ${summary.passedRules}/${summary.totalRules} 通过`);
    return summary;
  }

  /**
   * 收集所有未通过的规则结果
   * @returns 未通过的规则结果数组
   */
  public getFailedRules(): RuleExecutionResult[] {
    return this.executionHistory.filter((result) => !result.passed);
  }

  /**
   * 收集高危规则结果
   * @returns 高危规则结果数组
   */
  public getHighRiskRules(): RuleExecutionResult[] {
    return this.executionHistory.filter(
      (result) =>
        result.severity === RuleSeverity.HIGH || result.severity === RuleSeverity.CRITICAL
    );
  }

  /**
   * 将规则执行结果转换为 PatientAnalysisResult
   * @param patientId 患者ID
   * @param ruleResults 规则结果
   * @returns 患者分析结果
   */
  public toPatientAnalysisResult(
    patientId: string,
    ruleResults: RuleExecutionResult[]
  ): PatientAnalysisResult {
    const ruleViolations = ruleResults.map((r) => ({
      passed: r.passed,
      ruleId: r.ruleId,
      message: r.message,
      riskLevel: this.mapSeverityToRiskLevel(r.severity),
      details: r.details,
      violations: r.violations,
    }));

    // 计算风险评分
    const riskScore = this.calculateRiskScore(ruleViolations);
    const riskLevel = this.mapRiskScoreToLevel(riskScore);

    return {
      patientId,
      overallRiskScore: riskScore,
      riskLevel,
      ruleViolations,
      isValid: ruleViolations.every((v) => v.passed),
    };
  }

  /**
   * 计算综合风险评分
   * @param violations 违反项列表
   * @returns 风险评分 (0-100)
   */
  public calculateRiskScore(violations: RuleResult[]): number {
    if (violations.length === 0) return 0;

    let score = 0;
    const weightMap = {
      [RuleSeverity.LOW]: 1,
      [RuleSeverity.MEDIUM]: 3,
      [RuleSeverity.HIGH]: 5,
      [RuleSeverity.CRITICAL]: 10,
    };

    for (const v of violations) {
      if (!v.passed) {
        const weight = weightMap[v.ruleId as keyof typeof weightMap] || 1;
        score += weight * 10;
      }
    }

    return Math.min(score, 100);
  }

  /**
   * 将规则严重度映射为风险等级
   * @param severity 规则严重度
   * @returns 风险等级
   */
  public mapSeverityToRiskLevel(severity: RuleSeverity): RiskLevel {
    switch (severity) {
      case RuleSeverity.LOW:
        return RiskLevel.LOW;
      case RuleSeverity.MEDIUM:
        return RiskLevel.MEDIUM;
      case RuleSeverity.HIGH:
      case RuleSeverity.CRITICAL:
        return RiskLevel.HIGH;
      default:
        return RiskLevel.LOW;
    }
  }

  /**
   * 将风险评分映射为风险等级
   * @param score 风险评分 (0-100)
   * @returns 风险等级
   */
  public mapRiskScoreToLevel(score: number): RiskLevel {
    if (score < 40) return RiskLevel.LOW;
    if (score < 70) return RiskLevel.MEDIUM;
    return RiskLevel.HIGH;
  }

  /**
   * 根据规则结果生成 AnalysisResult
   * @param ruleResults 规则结果
   * @param patientId 患者ID
   * @returns 分析结果
   */
  public toAnalysisResult(
    ruleResults: RuleExecutionResult[],
    patientId: string = 'unknown'
  ): AnalysisResult {
    const failedRules = ruleResults.filter((r) => !r.passed);
    const triggeredRules = failedRules.map((r) => r.ruleId);

    // 计算摘要
    const summary: AnalysisSummary = {
      totalRecords: 1,
      highRiskCount: failedRules.filter((r) => r.severity === RuleSeverity.HIGH).length,
      mediumRiskCount: failedRules.filter((r) => r.severity === RuleSeverity.MEDIUM).length,
      lowRiskCount: failedRules.filter((r) => r.severity === RuleSeverity.LOW).length,
      validRecords: failedRules.length === 0 ? 1 : 0,
      invalidRecords: failedRules.length > 0 ? 1 : 0,
      highRiskPatients: failedRules.length > 0 ? [patientId] : [],
    };

    return {
      reportId: `REPORT_${Date.now()}`,
      analyzeTime: new Date().toISOString(),
      totalPatients: 1,
      summary,
      patientResults: [this.toPatientAnalysisResult(patientId, ruleResults)],
      rulesTriggered: triggeredRules,
    };
  }

  /**
   * 清空规则引擎
   */
  public clear(): void {
    this.rules.clear();
    this.ruleOrder = [];
    this.executionHistory = [];
    console.log('[RuleEngine] 已清空所有规则');
  }

  /**
   * 获取执行历史
   * @returns 执行历史数组
   */
  public getExecutionHistory(): RuleExecutionResult[] {
    return this.executionHistory;
  }

  /**
   * 生成风险标记列表
   * @param ruleResults 规则结果
   * @returns 风险标记列表
   */
  public generateRiskFlags(ruleResults: RuleExecutionResult[]): RiskFlag[] {
    return ruleResults
      .filter((r) => !r.passed)
      .map((r) => ({
        code: r.ruleId,
        message: r.message,
        level: this.mapSeverityToRiskLevel(r.severity),
        source: 'RULE_ENGINE' as const,
      }));
  }
}

/**
 * 规则工厂类
 * 提供常用规则的创建方法
 */
export class RuleFactory {
  /**
   * 创建费用倒挂检测规则
   */
  public static createCostInversionRule(): Rule {
    return {
      id: 'COST_INVERSION_001',
      name: '费用倒挂检测规则',
      category: RuleCategory.COST_PATTERN,
      severity: RuleSeverity.HIGH,
      description: '检测出院后产生的异常高额费用',
      check: (patient: PatientRecord): RuleResult => {
        if (patient.chargeItems.length === 0) {
          return { passed: true, ruleId: 'COST_INVERSION_001', message: '无费用明细，跳过检查' };
        }

        const dischargeDate = new Date(patient.dischargeTime);
        const postDischargeCharges = patient.chargeItems.filter((item) => {
          const chargeDate = new Date(item.chargeTime);
          return chargeDate > dischargeDate;
        });

        if (postDischargeCharges.length === 0) {
          return { passed: true, ruleId: 'COST_INVERSION_001', message: '无出院后费用，检查通过' };
        }

        // 计算出院前平均费用
        const preDischargeCharges = patient.chargeItems.filter((item) => {
          const chargeDate = new Date(item.chargeTime);
          return chargeDate <= dischargeDate;
        });

        const preDischargeAvg =
          preDischargeCharges.length > 0
            ? preDischargeCharges.reduce((sum, item) => sum + item.totalCost, 0) /
              preDischargeCharges.length
            : 0;

        // 检测异常费用峰值
        const violations: Violation[] = [];
        for (const charge of postDischargeCharges) {
          if (charge.totalCost > preDischargeAvg * 3) {
            violations.push({
              type: 'cost_inversion',
              message: `出院后费用 ${charge.itemName} (${charge.totalCost}元) 为出院前平均费用 (${preDischargeAvg.toFixed(0)}元) 的 ${(
                charge.totalCost / preDischargeAvg
              ).toFixed(1)} 倍`,
              severity: RuleSeverity.HIGH,
            });
          }
        }

        return {
          passed: violations.length === 0,
          ruleId: 'COST_INVERSION_001',
          message: violations.length > 0 ? `发现 ${violations.length} 笔异常出院后费用` : '检查通过',
          violations,
          details: {
            postDischargeCount: postDischargeCharges.length,
            postDischargeTotal: postDischargeCharges.reduce((sum, item) => sum + item.totalCost, 0),
            preDischargeAvg,
          },
        };
      },
    };
  }

  /**
   * 创建诊断-治疗匹配规则
   * 使用新的诊断-治疗匹配规则实现
   */
  public static createDiagnosisTreatmentMatchRule(): Rule {
    return createDiagnosisTreatmentMatchRule(DEFAULT_DIAGNOSIS_TREATMENT_MATCH_CONFIG);
  }

  /**
   * 创建时间跳跃检测规则
   */
  public static createTimeJumpRule(): Rule {
    return {
      id: 'TIME_JUMP_001',
      name: '时间跳跃检测规则',
      category: RuleCategory.TIME_LOGIC,
      severity: RuleSeverity.HIGH,
      description: '检测结算时间早于入院时间等时间跳跃异常',
      check: (patient: PatientRecord): RuleResult => {
        const violations: Violation[] = [];

        // 检查入院时间是否有效
        const admissionDate = new Date(patient.admissionTime);
        if (isNaN(admissionDate.getTime())) {
          violations.push({
            type: 'time_invalid',
            message: '入院时间格式无效',
            severity: RuleSeverity.MEDIUM,
          });
        }

        // 检查时间跳跃异常
        // 首先解析出院时间（如果存在）
        let dischargeDate: Date | null = null;
        if (patient.dischargeTime) {
          dischargeDate = new Date(patient.dischargeTime);
          if (isNaN(dischargeDate.getTime())) {
            violations.push({
              type: 'time_invalid',
              message: '出院时间格式无效',
              severity: RuleSeverity.MEDIUM,
            });
            dischargeDate = null;
          } else if (dischargeDate < admissionDate) {
            violations.push({
              type: 'time_jump',
              message: `出院时间 (${patient.dischargeTime}) 早于入院时间 (${patient.admissionTime})`,
              severity: RuleSeverity.CRITICAL,
            });
          }
        }

        // 检查费用时间是否早于入院时间或晚于出院时间
        for (let i = 0; i < patient.chargeItems.length; i++) {
          const charge = patient.chargeItems[i];
          const chargeDate = new Date(charge.chargeTime);

          if (isNaN(chargeDate.getTime())) {
            violations.push({
              type: 'time_invalid',
              message: `费用[${i}]时间格式无效`,
              severity: RuleSeverity.MEDIUM,
            });
          } else {
            if (chargeDate < admissionDate) {
              violations.push({
                type: 'time_jump',
                message: `费用[${i}] (${charge.itemName}) 时间 (${charge.chargeTime}) 早于入院时间`,
                severity: RuleSeverity.HIGH,
              });
            }
            if (dischargeDate && chargeDate > dischargeDate) {
              // 超过出院时间30天视为异常
              const daysDiff = (chargeDate.getTime() - dischargeDate.getTime()) / (1000 * 60 * 60 * 24);
              if (daysDiff > 30) {
                violations.push({
                  type: 'time_jump',
                  message: `费用[${i}] (${charge.itemName}) 时间 (${charge.chargeTime}) 超过出院时间30天`,
                  severity: RuleSeverity.HIGH,
                });
              }
            }
          }
        }

        return {
          passed: violations.length === 0,
          ruleId: 'TIME_JUMP_001',
          message: violations.length > 0 ? `发现 ${violations.length} 个时间跳跃异常` : '时间跳跃检查通过',
          violations,
          details: {
            totalChargeItems: patient.chargeItems.length,
            violationCount: violations.length,
          },
        };
      },
    };
  }

  /**
   * 创建时间顺序规则
   */
  public static createTimeOrderRule(): Rule {
    return {
      id: 'TIME_ORDER_001',
      name: '时间顺序规则',
      category: RuleCategory.TIME_LOGIC,
      severity: RuleSeverity.CRITICAL,
      description: '检查时间戳是否乱序',
      check: (patient: PatientRecord): RuleResult => {
        const violations: Violation[] = [];
        const allTimes: { time: string; label: string }[] = [];

        // 收集所有关键时间点
        allTimes.push({ time: patient.admissionTime, label: '入院时间' });

        patient.chargeItems.forEach((item, index) => {
          allTimes.push({ time: item.chargeTime, label: `费用[${index}]` });
        });

        patient.procedures.forEach((proc, index) => {
          allTimes.push({ time: proc.time, label: `手术[${index}]` });
        });

        if (patient.dischargeTime) {
          allTimes.push({ time: patient.dischargeTime, label: '出院时间' });
        }

        // 排序检查
        for (let i = 1; i < allTimes.length; i++) {
          const currentTime = new Date(allTimes[i].time);
          const prevTime = new Date(allTimes[i - 1].time);

          if (currentTime < prevTime) {
            violations.push({
              type: 'time_order',
              message: `${allTimes[i].label} (${allTimes[i].time}) 早于 ${allTimes[i - 1].label} (${allTimes[i - 1].time})`,
              severity: RuleSeverity.HIGH,
            });
          }
        }

        return {
          passed: violations.length === 0,
          ruleId: 'TIME_ORDER_001',
          message: violations.length > 0 ? `发现 ${violations.length} 个时间顺序异常` : '时间顺序检查通过',
          violations,
          details: {
            totalCheckpoints: allTimes.length,
            violationCount: violations.length,
          },
        };
      },
    };
  }
}
