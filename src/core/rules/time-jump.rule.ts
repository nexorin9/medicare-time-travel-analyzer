/**
 * 时空跳跃检测规则
 * 检测时间戳是否乱序（如出院时间早于检查时间）、时间间隔异常（如检查时间间隔为负）、
 * 结算时间早于入院时间等时间逻辑异常。
 */

import {
  PatientRecord,
  Rule,
  RuleResult,
  RuleCategory,
  RuleSeverity,
  Violation,
  Diagnosis,
  SettlementRecord,
} from '../models';

/**
 * 时空跳跃检测配置
 */
export interface TimeJumpConfig {
  // 是否检查费用时间顺序
  checkChargeTimeOrder: boolean;
  // 是否检查诊断时间顺序
  checkDiagnosisTimeOrder: boolean;
  // 是否检查手术时间顺序
  checkProcedureTimeOrder: boolean;
  // 是否检查结算时间早于入院
  checkSettlementBeforeAdmission: boolean;
  // 时间间隔容差（毫秒），允许短时间内的前后误差
  timeToleranceMs: number;
}

/**
 * 默认配置
 */
export const DEFAULT_TIME_JUMP_CONFIG: TimeJumpConfig = {
  checkChargeTimeOrder: true,
  checkDiagnosisTimeOrder: true,
  checkProcedureTimeOrder: true,
  checkSettlementBeforeAdmission: true,
  timeToleranceMs: 60 * 60 * 1000, // 1小时容差
};

/**
 * 时间点信息
 */
export interface TimePoint {
  time: string;
  label: string;
  source: string;
}

/**
 * 时空跳跃检测报告
 */
export interface TimeJumpReport {
  ruleId: string;
  ruleName: string;
  passed: boolean;
  totalCheckpoints: number;
  violations: Violation[];
  jumpDetails: TimeJumpDetail[];
}

/**
 * 时空跳跃违规项
 */
export interface TimeJumpViolation {
  type: 'time_reversal' | 'negative_interval' | 'settlement_before_admission' | 'chronological_error';
  message: string;
  severity: RuleSeverity;
  timePoint: TimePoint;
  previousTimePoint?: TimePoint;
}

/**
 * 时空跳跃细节
 */
export interface TimeJumpDetail {
  type: string;
  timePoint: TimePoint;
  previousPoint?: TimePoint;
  intervalMs?: number;
  intervalText?: string;
}

/**
 * 创建时空跳跃检测规则
 * 检测时间戳是否乱序、时间间隔异常、结算时间早于入院等时间逻辑异常
 *
 * @param config 时空跳跃检测配置
 * @returns Rule 规则对象
 */
export function createTimeJumpRule(config: TimeJumpConfig = DEFAULT_TIME_JUMP_CONFIG): Rule {
  return {
    id: 'TIME_JUMP_001',
    name: '时空跳跃检测规则',
    category: RuleCategory.TIME_LOGIC,
    severity: RuleSeverity.CRITICAL,
    description: '检测时间戳乱序、时间间隔异常、结算时间早于入院等时间逻辑异常',
    check: (patient: PatientRecord): RuleResult => {
      const violations: Violation[] = [];
      const jumpDetails: TimeJumpDetail[] = [];

      // 1. 检查费用时间顺序
      if (config.checkChargeTimeOrder) {
        const chargeViolations = checkChargeTimeOrder(patient, config);
        violations.push(...chargeViolations);
        jumpDetails.push(...chargeViolations.map(v => ({
          type: v.type as string,
          timePoint: {
            time: v.message,
            label: v.message,
            source: 'CHARGE_ITEMS',
          },
        })));
      }

      // 2. 检查诊断时间顺序
      if (config.checkDiagnosisTimeOrder) {
        const diagnosisViolations = checkDiagnosisTimeOrder(patient, config);
        violations.push(...diagnosisViolations);
      }

      // 3. 检查手术时间顺序
      if (config.checkProcedureTimeOrder) {
        const procedureViolations = checkProcedureTimeOrder(patient, config);
        violations.push(...procedureViolations);
      }

      // 4. 检查结算时间早于入院（如果有结算记录）
      if (config.checkSettlementBeforeAdmission) {
        const settlementViolations = checkSettlementBeforeAdmission(patient, config);
        violations.push(...settlementViolations);
      }

      // 5. 检查整体时间线（所有时间点排序）
      const timelineViolations = checkTimelineOrder(patient, config);
      violations.push(...timelineViolations);

      // 生成详细报告
      const allTimePoints = collectAllTimePoints(patient);
      const chronologicalReport = buildChronologicalReport(allTimePoints);

      // 返回检查结果
      if (violations.length === 0) {
        return {
          passed: true,
          ruleId: 'TIME_JUMP_001',
          message: '时间逻辑检查通过',
          details: {
            totalCheckpoints: allTimePoints.length,
            violationCount: 0,
            timeRange: {
              first: allTimePoints.length > 0 ? allTimePoints[0].time : null,
              last: allTimePoints.length > 0 ? allTimePoints[allTimePoints.length - 1].time : null,
            },
            isChronological: true,
          },
        };
      }

      return {
        passed: false,
        ruleId: 'TIME_JUMP_001',
        message: `发现 ${violations.length} 处时间逻辑异常（时空跳跃）`,
        violations,
        details: {
          totalCheckpoints: allTimePoints.length,
          violationCount: violations.length,
          timeRange: {
            first: allTimePoints.length > 0 ? allTimePoints[0].time : null,
            last: allTimePoints.length > 0 ? allTimePoints[allTimePoints.length - 1].time : null,
          },
          chronologicalReport,
          jumpDetails,
          violationsByType: groupViolationsByType(violations),
        },
      };
    },
  };
}

/**
 * 检查费用时间顺序
 */
function checkChargeTimeOrder(
  patient: PatientRecord,
  config: TimeJumpConfig
): Violation[] {
  const violations: Violation[] = [];

  if (!patient.chargeItems || patient.chargeItems.length < 2) {
    return violations;
  }

  const chargeItems = [...patient.chargeItems];
  const dischargeDate = new Date(patient.dischargeTime);

  for (let i = 1; i < chargeItems.length; i++) {
    const prevItem = chargeItems[i - 1];
    const currItem = chargeItems[i];

    const prevTime = new Date(prevItem.chargeTime);
    const currTime = new Date(currItem.chargeTime);

    // 直接比较时间，检查是否有倒置
    const differenceMs = currTime.getTime() - prevTime.getTime();
    const minAllowedDifference = -config.timeToleranceMs; // 允许前向误差不超过容差

    if (differenceMs < minAllowedDifference) {
      violations.push({
        type: 'negative_interval',
        message: `费用时间间隔异常：${currItem.itemName} (${currItem.chargeTime}) 早于 ${prevItem.itemName} (${prevItem.chargeTime})，间隔 ${Math.round(-differenceMs / 60000)} 分钟`,
        severity: RuleSeverity.HIGH,
      });
    }
  }

  // 检查出院后费用时间是否早于出院时间
  for (const item of chargeItems) {
    const chargeTime = new Date(item.chargeTime);
    if (chargeTime.getTime() > dischargeDate.getTime()) {
      const daysAfter = (chargeTime.getTime() - dischargeDate.getTime()) / (1000 * 60 * 60 * 24);
      if (daysAfter < 0.1) { // 2.4小时内的费用
        violations.push({
          type: 'chronological_error',
          message: `出院后费用 "${item.itemName}" (${item.chargeTime}) 在出院时间 (${patient.dischargeTime}) 后不到2.4小时内，时间记录可能不准确`,
          severity: RuleSeverity.MEDIUM,
        });
      }
    }
  }

  return violations;
}

/**
 * 检查诊断时间顺序
 */
function checkDiagnosisTimeOrder(
  patient: PatientRecord,
  config: TimeJumpConfig
): Violation[] {
  const violations: Violation[] = [];
  const diagnoses: { diag: Diagnosis; type: string }[] = [];

  if (patient.admitDiag) {
    diagnoses.push({ diag: patient.admitDiag, type: '入院诊断' });
  }

  for (const diag of patient.inHospitalDiags) {
    diagnoses.push({ diag, type: '住院诊断' });
  }

  if (patient.dischargeDiag) {
    diagnoses.push({ diag: patient.dischargeDiag, type: '出院诊断' });
  }

  if (diagnoses.length < 2) {
    return violations;
  }

  for (let i = 1; i < diagnoses.length; i++) {
    const prevDiag = diagnoses[i - 1];
    const currDiag = diagnoses[i];

    const prevTime = new Date(prevDiag.diag.time);
    const currTime = new Date(currDiag.diag.time);

    // 直接比较时间，检查是否有倒置
    const differenceMs = currTime.getTime() - prevTime.getTime();
    const minAllowedDifference = -config.timeToleranceMs; // 允许前向误差不超过容差

    if (differenceMs < minAllowedDifference) {
      violations.push({
        type: 'time_reversal',
        message: `诊断时间颠倒：${currDiag.diag.name} (${currDiag.diag.time}) 早于 ${prevDiag.diag.name} (${prevDiag.diag.time})`,
        severity: RuleSeverity.HIGH,
      });
    }
  }

  return violations;
}

/**
 * 检查手术时间顺序
 */
function checkProcedureTimeOrder(
  patient: PatientRecord,
  config: TimeJumpConfig
): Violation[] {
  const violations: Violation[] = [];
  const procedures = patient.procedures;

  if (procedures.length < 2) {
    return violations;
  }

  for (let i = 1; i < procedures.length; i++) {
    const prevProc = procedures[i - 1];
    const currProc = procedures[i];

    const prevTime = new Date(prevProc.time);
    const currTime = new Date(currProc.time);

    // 直接比较时间，检查是否有倒置
    const differenceMs = currTime.getTime() - prevTime.getTime();
    const minAllowedDifference = -config.timeToleranceMs; // 允许前向误差不超过容差

    if (differenceMs < minAllowedDifference) {
      violations.push({
        type: 'time_reversal',
        message: `手术时间颠倒：${currProc.name} (${currProc.time}) 早于 ${prevProc.name} (${prevProc.time})`,
        severity: RuleSeverity.HIGH,
      });
    }
  }

  return violations;
}

/**
 * 检查结算时间早于入院时间
 */
function checkSettlementBeforeAdmission(
  patient: PatientRecord,
  _config: TimeJumpConfig
): Violation[] {
  const violations: Violation[] = [];

  // 检查是否有结算记录（通过扩展属性）
  const settlementRecord = (patient as any).settlementRecord as SettlementRecord | undefined;

  if (!settlementRecord || !settlementRecord.settlementTime) {
    return violations;
  }

  const settlementTime = new Date(settlementRecord.settlementTime);
  const admissionTime = new Date(patient.admissionTime);

  if (settlementTime.getTime() < admissionTime.getTime()) {
    const daysBefore = (admissionTime.getTime() - settlementTime.getTime()) / (1000 * 60 * 60 * 24);
    violations.push({
      type: 'settlement_before_admission',
      message: `结算时间 (${settlementRecord.settlementTime}) 早于入院时间 (${patient.admissionTime})，提前 ${daysBefore.toFixed(1)} 天`,
      severity: RuleSeverity.CRITICAL,
    });
  }

  return violations;
}

/**
 * 检查整体时间线排序
 */
function checkTimelineOrder(patient: PatientRecord, config: TimeJumpConfig): Violation[] {
  const violations: Violation[] = [];
  const allTimePoints = collectAllTimePoints(patient);

  if (allTimePoints.length < 2) {
    return violations;
  }

  // 检查是否有时间点乱序
  for (let i = 1; i < allTimePoints.length; i++) {
    const prevPoint = allTimePoints[i - 1];
    const currPoint = allTimePoints[i];

    const prevTime = new Date(prevPoint.time);
    const currTime = new Date(currPoint.time);

    // 直接比较时间，容差用于允许微小误差（如1分钟内）
    // 如果 currTime >= prevTime - tolerance，则认为顺序正确
    const differenceMs = currTime.getTime() - prevTime.getTime();
    const minAllowedDifference = -config.timeToleranceMs; // 允许前向误差不超过容差

    if (differenceMs < minAllowedDifference) {
      violations.push({
        type: 'time_reversal',
        message: `时间线异常：${currPoint.label} (${currPoint.time}) 早于 ${prevPoint.label} (${prevPoint.time})`,
        severity: RuleSeverity.HIGH,
      });
    }
  }

  // 检查出院时间是否早于入院时间
  const admissionTime = new Date(patient.admissionTime);
  const dischargeTime = new Date(patient.dischargeTime);

  if (dischargeTime.getTime() <= admissionTime.getTime()) {
    violations.push({
      type: 'time_reversal',
      message: `出院时间 (${patient.dischargeTime}) 不晚于入院时间 (${patient.admissionTime})`,
      severity: RuleSeverity.CRITICAL,
    });
  }

  return violations;
}

/**
 * 收集所有时间点
 */
function collectAllTimePoints(patient: PatientRecord): TimePoint[] {
  const timePoints: TimePoint[] = [];

  // 入院时间
  timePoints.push({ time: patient.admissionTime, label: '入院', source: 'PATIENT_RECORD' });

  // 收集费用时间
  for (const item of patient.chargeItems) {
    timePoints.push({ time: item.chargeTime, label: `费用[${item.itemName}]`, source: 'CHARGE_ITEM' });
  }

  // 收集诊断时间
  if (patient.admitDiag) {
    timePoints.push({ time: patient.admitDiag.time, label: `诊断[${patient.admitDiag.name}]`, source: 'DIAGNOSIS' });
  }

  for (const diag of patient.inHospitalDiags) {
    timePoints.push({ time: diag.time, label: `诊断[${diag.name}]`, source: 'DIAGNOSIS' });
  }

  if (patient.dischargeDiag) {
    timePoints.push({ time: patient.dischargeDiag.time, label: `诊断[${patient.dischargeDiag.name}]`, source: 'DIAGNOSIS' });
  }

  // 收集手术时间
  for (const proc of patient.procedures) {
    timePoints.push({ time: proc.time, label: `手术[${proc.name}]`, source: 'PROCEDURE' });
  }

  // 出院时间
  timePoints.push({ time: patient.dischargeTime, label: '出院', source: 'PATIENT_RECORD' });

  // 生命体征时间
  for (const vs of patient.vitalSigns) {
    timePoints.push({ time: vs.time, label: '生命体征', source: 'VITAL_SIGN' });
  }

  // 收集结算时间（如果有）
  const settlementRecord = (patient as any).settlementRecord as SettlementRecord | undefined;
  if (settlementRecord && settlementRecord.settlementTime) {
    timePoints.push({ time: settlementRecord.settlementTime, label: '结算', source: 'SETTLEMENT' });
  }

  // 按时间排序
  timePoints.sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());

  return timePoints;
}

/**
 * 构建时间线顺序报告
 */
function buildChronologicalReport(timePoints: TimePoint[]): string {
  if (timePoints.length === 0) {
    return '无时间点可排序';
  }

  let report = '时间线顺序：\n';
  for (let i = 0; i < timePoints.length; i++) {
    const point = timePoints[i];
    report += `  ${i + 1}. [${point.source}] ${point.label} @ ${point.time}\n`;
  }

  // 检查是否有明显的时间跳跃（超过24小时）
  for (let i = 1; i < timePoints.length; i++) {
    const prevTime = new Date(timePoints[i - 1].time);
    const currTime = new Date(timePoints[i].time);
    const gapHours = (currTime.getTime() - prevTime.getTime()) / (1000 * 60 * 60);

    if (gapHours > 24) {
      report += `  ⚠️  时间跳跃：从 ${timePoints[i - 1].label} 到 ${timePoints[i].label} 跨度 ${gapHours.toFixed(1)} 小时\n`;
    }
  }

  return report;
}

/**
 * 按类型分组违规项
 */
function groupViolationsByType(violations: Violation[]): Record<string, Violation[]> {
  const grouped: Record<string, Violation[]> = {};
  for (const v of violations) {
    if (!grouped[v.type]) {
      grouped[v.type] = [];
    }
    grouped[v.type].push(v);
  }
  return grouped;
}

/**
 * 从规则结果中提取时空跳跃报告
 */
export function extractTimeJumpReport(result: RuleResult): TimeJumpReport {
  const details = result.details as {
    totalCheckpoints?: number;
    violations?: Violation[];
    jumpDetails?: TimeJumpDetail[];
    chronologicalReport?: string;
    violationsByType?: Record<string, Violation[]>;
  };

  // 将 Violation[] 转换为 TimeJumpViolation[]（如果需要）
  const violations = details?.violations || [];

  return {
    ruleId: result.ruleId,
    ruleName: '时空跳跃检测规则',
    passed: result.passed,
    totalCheckpoints: details?.totalCheckpoints || 0,
    violations,
    jumpDetails: details?.jumpDetails || [],
  };
}

/**
 * 检测时间跳跃指数
 * 用于评估患者记录的时间逻辑异常程度
 */
export function detectTimeJumpIndex(patient: PatientRecord): number {
  const allTimePoints = collectAllTimePoints(patient);
  if (allTimePoints.length < 2) {
    return 0;
  }

  let jumpIndex = 0;
  for (let i = 1; i < allTimePoints.length; i++) {
    const prevTime = new Date(allTimePoints[i - 1].time);
    const currTime = new Date(allTimePoints[i].time);
    const intervalMs = currTime.getTime() - prevTime.getTime();

    // 负值间隔增加跳数
    if (intervalMs < 0) {
      jumpIndex += Math.abs(intervalMs) / (1000 * 60 * 60); // 小时数
    }
  }

  // 结算时间早于入院的惩罚
  const settlementRecord = (patient as any).settlementRecord as SettlementRecord | undefined;
  if (settlementRecord && settlementRecord.settlementTime) {
    const settlementTime = new Date(settlementRecord.settlementTime);
    const admissionTime = new Date(patient.admissionTime);
    if (settlementTime.getTime() < admissionTime.getTime()) {
      jumpIndex += 100; // 严重惩罚
    }
  }

  return Math.round(jumpIndex * 10) / 10;
}
