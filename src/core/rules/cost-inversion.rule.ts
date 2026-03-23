/**
 * 费用倒挂检测规则
 * 检测出院后产生的费用是否异常（高于出院前平均费用一定倍数）
 */

import { PatientRecord, Rule, RuleResult, RuleCategory, RuleSeverity, Violation } from '../models';

/**
 * 费用倒挂规则配置
 */
export interface CostInversionConfig {
  // 出院后费用倍数阈值（默认3倍）
  multiplierThreshold: number;
  // 最低异常费用金额（用于过滤小金额）
  minAmountThreshold: number;
}

/**
 * 默认配置
 */
export const DEFAULT_COST_INVERSION_CONFIG: CostInversionConfig = {
  multiplierThreshold: 3,
  minAmountThreshold: 1000,
};

/**
 * 创建费用倒挂检测规则
 * 检测出院后产生的费用是否异常（高于出院前平均费用一定倍数）
 *
 * @param config 费用倒挂检测配置
 * @returns Rule 规则对象
 */
export function createCostInversionRule(config: CostInversionConfig = DEFAULT_COST_INVERSION_CONFIG): Rule {
  return {
    id: 'COST_INVERSION_001',
    name: '费用倒挂检测规则',
    category: RuleCategory.COST_PATTERN,
    severity: RuleSeverity.HIGH,
    description: '检测出院后产生的异常高额费用，费用倍数超过阈值或时间跨度异常',
    check: (patient: PatientRecord): RuleResult => {
      // 检查是否有费用明细
      if (!patient.chargeItems || patient.chargeItems.length === 0) {
        return {
          passed: true,
          ruleId: 'COST_INVERSION_001',
          message: '无费用明细，跳过检查',
        };
      }

      // 解析出院时间
      const dischargeDate = new Date(patient.dischargeTime);
      if (isNaN(dischargeDate.getTime())) {
        return {
          passed: false,
          ruleId: 'COST_INVERSION_001',
          message: '出院时间格式无效，无法进行费用倒挂检测',
          details: { error: 'invalid_discharge_time' },
        };
      }

      // 分类费用：出院前 vs 出院后
      const preDischargeCharges = patient.chargeItems.filter((item) => {
        const chargeDate = new Date(item.chargeTime);
        return chargeDate <= dischargeDate;
      });

      const postDischargeCharges = patient.chargeItems.filter((item) => {
        const chargeDate = new Date(item.chargeTime);
        return chargeDate > dischargeDate;
      });

      // 如果没有出院后费用，检查通过
      if (postDischargeCharges.length === 0) {
        return {
          passed: true,
          ruleId: 'COST_INVERSION_001',
          message: '无出院后费用，检查通过',
        };
      }

      // 计算出院前平均费用基线
      const preDischargeTotal = preDischargeCharges.reduce((sum, item) => sum + item.totalCost, 0);
      const preDischargeAvg =
        preDischargeCharges.length > 0 ? preDischargeTotal / preDischargeCharges.length : 0;

      // 检测出院后异常费用峰值
      const violations: Violation[] = [];
      let postDischargeTotal = 0;

      for (const charge of postDischargeCharges) {
        postDischargeTotal += charge.totalCost;

        // 检查单笔费用是否超过阈值
        if (charge.totalCost >= config.minAmountThreshold && preDischargeAvg > 0) {
          const ratio = charge.totalCost / preDischargeAvg;
          if (ratio > config.multiplierThreshold) {
            violations.push({
              type: 'cost_inversion_single',
              message: `出院后费用 "${charge.itemName}" (${charge.totalCost}元) 为出院前平均费用 (${preDischargeAvg.toFixed(0)}元) 的 ${ratio.toFixed(1)} 倍`,
              severity: RuleSeverity.HIGH,
            });
          }
        }
      }

      // 检查出院后时间跨度（出院后1天内产生大量费用）
      const postDischargeDates = postDischargeCharges.map((item) => new Date(item.chargeTime));
      const maxPostDischargeDate = new Date(Math.max(...postDischargeDates.map((d) => d.getTime())));
      const daysAfterDischarge = (maxPostDischargeDate.getTime() - dischargeDate.getTime()) / (1000 * 60 * 60 * 24);

      // 如果出院后1天内产生大量费用，标记为异常
      if (daysAfterDischarge <= 1 && postDischargeTotal > config.minAmountThreshold) {
        violations.push({
          type: 'cost_inversion_timespan',
          message: `出院后 ${daysAfterDischarge.toFixed(1)} 天内产生高额费用 ${postDischargeTotal} 元，时间跨度异常`,
          severity: RuleSeverity.MEDIUM,
        });
      }

      // 返回检查结果
      if (violations.length === 0) {
        return {
          passed: true,
          ruleId: 'COST_INVERSION_001',
          message: '费用倒挂检查通过',
          details: {
            preDischargeCount: preDischargeCharges.length,
            preDischargeTotal,
            preDischargeAvg,
            postDischargeCount: postDischargeCharges.length,
            postDischargeTotal,
            daysAfterDischarge: daysAfterDischarge.toFixed(1),
          },
        };
      }

      return {
        passed: false,
        ruleId: 'COST_INVERSION_001',
        message: `发现 ${violations.length} 处费用倒挂异常`,
        violations,
        details: {
          preDischargeCount: preDischargeCharges.length,
          preDischargeTotal,
          preDischargeAvg,
          postDischargeCount: postDischargeCharges.length,
          postDischargeTotal,
          daysAfterDischarge: daysAfterDischarge.toFixed(1),
          violationCount: violations.length,
        },
      };
    },
  };
}

/**
 * 从规则引擎结果中提取费用倒挂报告
 */
export interface CostInversionReport {
  ruleId: string;
  ruleName: string;
  passed: boolean;
  preDischargeCount: number;
  preDischargeTotal: number;
  preDischargeAvg: number;
  postDischargeCount: number;
  postDischargeTotal: number;
  daysAfterDischarge: number;
  violations: Violation[];
}

/**
 * 从规则结果中提取费用倒挂报告
 */
export function extractCostInversionReport(result: RuleResult): CostInversionReport {
  const details = result.details as {
    preDischargeCount: number;
    preDischargeTotal: number;
    preDischargeAvg: number;
    postDischargeCount: number;
    postDischargeTotal: number;
    daysAfterDischarge?: string | number;
  };

  const days = details?.daysAfterDischarge;
  const daysNum = typeof days === 'string' ? parseFloat(days) : (days as number) || 0;

  return {
    ruleId: result.ruleId,
    ruleName: '费用倒挂检测规则',
    passed: result.passed,
    preDischargeCount: details?.preDischargeCount || 0,
    preDischargeTotal: details?.preDischargeTotal || 0,
    preDischargeAvg: details?.preDischargeAvg || 0,
    postDischargeCount: details?.postDischargeCount || 0,
    postDischargeTotal: details?.postDischargeTotal || 0,
    daysAfterDischarge: Math.round(daysNum * 10) / 10,
    violations: result.violations || [],
  };
}
