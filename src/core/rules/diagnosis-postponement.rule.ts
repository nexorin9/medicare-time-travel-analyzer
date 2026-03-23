/**
 * 诊断后置检测规则
 * 对比入院诊断与出院诊断的差异，如果出院诊断包含罕见病或高权重DRG对应的疾病，
 * 但入院诊断无相关记录，则标记为可疑。
 */

import {
  PatientRecord,
  Rule,
  RuleResult,
  RuleCategory,
  RuleSeverity,
  Violation,
  Diagnosis,
} from '../models';

/**
 * 诊断严重度评分体系配置
 */
export interface DiagnosisSeverityConfig {
  // 常见病严重度映射
  commonDiseaseSeverity: Record<string, 'MILD' | 'MODERATE' | 'SEVERE' | 'CRITICAL'>;
  // 高风险病种列表（常见医保 fraud 关注病种）
  highRiskDiagnoses: string[];
  // DRG 权重映射（简化版）
  drgWeightMap: Record<string, number>;
}

/**
 * 默认配置
 */
export const DEFAULT_DIAGNOSIS_POSTPONEMENT_CONFIG: DiagnosisSeverityConfig = {
  commonDiseaseSeverity: {
    '感冒': 'MILD',
    '上呼吸道感染': 'MILD',
    '高血压': 'MODERATE',
    '糖尿病': 'MODERATE',
    '胃炎': 'MILD',
    '阑尾炎': 'MODERATE',
    '胆囊炎': 'MODERATE',
    '肺炎': 'SEVERE',
    '心肌梗死': 'CRITICAL',
    '脑卒中': 'CRITICAL',
    '癌症': 'CRITICAL',
    '恶性肿瘤': 'CRITICAL',
    '白血病': 'CRITICAL',
    '肾衰竭': 'CRITICAL',
    '器官衰竭': 'CRITICAL',
  },
  highRiskDiagnoses: [
    '恶性肿瘤',
    '癌症',
    '白血病',
    '艾滋病',
    '梅毒',
    '肺结核',
    '精神类疾病',
    '器官移植',
    '罕见病',
  ],
  drgWeightMap: {
    '00': 1.0,
    '01': 1.5,
    '02': 2.0,
    '03': 3.0,
    '04': 5.0,
  },
};

/**
 * 诊断严重度比较结果
 */
export interface SeverityComparisonResult {
  admissionSeverity: 'MILD' | 'MODERATE' | 'SEVERE' | 'CRITICAL' | 'UNKNOWN';
  dischargeSeverity: 'MILD' | 'MODERATE' | 'SEVERE' | 'CRITICAL' | 'UNKNOWN';
  severityIncrease: number;
  highRiskDiagnoses: string[];
  possibleReasons: string[];
}

/**
 * 创建诊断后置检测规则
 * 对比入院诊断与出院诊断的差异，如果出院诊断包含罕见病或高权重DRG对应的疾病，
 * 但入院诊断无相关记录，则标记为可疑。
 *
 * @param config 诊断后置检测配置
 * @returns Rule 规则对象
 */
export function createDiagnosisPostponementRule(
  config: DiagnosisSeverityConfig = DEFAULT_DIAGNOSIS_POSTPONEMENT_CONFIG
): Rule {
  return {
    id: 'DIAG_POSTPONEMENT_001',
    name: '诊断后置检测规则',
    category: RuleCategory.TIME_LOGIC,
    severity: RuleSeverity.HIGH,
    description: '检测出院诊断是否包含高严重度疾病但入院诊断无相关记录',
    check: (patient: PatientRecord): RuleResult => {
      // 检查是否有诊断记录
      if (!patient.admitDiag && !patient.dischargeDiag) {
        return {
          passed: true,
          ruleId: 'DIAG_POSTPONEMENT_001',
          message: '无入院和出院诊断记录，跳过检查',
        };
      }

      // 如果只有出院诊断没有入院诊断，标记为可疑
      if (!patient.admitDiag && patient.dischargeDiag) {
        return {
          passed: false,
          ruleId: 'DIAG_POSTPONEMENT_001',
          message: '缺少入院诊断记录，无法验证诊断时序',
          violations: [
            {
              type: 'missing_admission_diagnosis',
              message: '缺少入院诊断记录，无法与出院诊断进行时序对比',
              severity: RuleSeverity.MEDIUM,
            },
          ],
          details: {
            dischargeDiagnosis: patient.dischargeDiag?.name,
            diagnosisTime: patient.dischargeDiag?.time,
          },
        };
      }

      // 如果只有入院诊断没有出院诊断
      if (patient.admitDiag && !patient.dischargeDiag) {
        return {
          passed: true,
          ruleId: 'DIAG_POSTPONEMENT_001',
          message: '无出院诊断记录，无法进行诊断后置检测',
          details: {
            admissionDiagnosis: patient.admitDiag.name,
          },
        };
      }

      // 对比入院和出院诊断
      const comparison = compareDiagnosisSeverity(
        patient.admitDiag!,
        patient.dischargeDiag!,
        config
      );

      // 检查是否有严重度显著增加的情况
      const violations: Violation[] = [];
      const suspiciousPoints: string[] = [];

      // 1. 检查严重度是否显著增加（从轻/中度变为重度/危重）
      if (comparison.severityIncrease >= 2) {
        violations.push({
          type: 'severity_significant_increase',
          message: `诊断严重度从 "${comparison.admissionSeverity}" 升级到 "${comparison.dischargeSeverity}"，升级幅度 ${comparison.severityIncrease} 级`,
          severity: RuleSeverity.HIGH,
        });
        suspiciousPoints.push(
          `入院时诊断为 ${comparison.admissionSeverity} 病情，出院时升级为 ${comparison.dischargeSeverity}`
        );
      }

      // 2. 检查是否出现高风险病种但入院时未记录
      if (comparison.highRiskDiagnoses.length > 0) {
        for (const highRisk of comparison.highRiskDiagnoses) {
          violations.push({
            type: 'high_risk_diagnosis_postponement',
            message: `高风险病种 "${highRisk}" 在出院诊断中出现，但入院诊断中未记录`,
            severity: RuleSeverity.CRITICAL,
          });
          suspiciousPoints.push(`高风险病种 "${highRisk}" 存在后置嫌疑`);
        }
      }

      // 3. 检查诊断名称变化是否异常（如从普通疾病变为癌症）
      if (isSuspiciousDiagnosisChange(patient.admitDiag!.name, patient.dischargeDiag!.name)) {
        violations.push({
          type: 'suspicious_diagnosis_change',
          message: `诊断从 "${patient.admitDiag!.name}" 变更为 "${patient.dischargeDiag!.name}"，变化模式可疑`,
          severity: RuleSeverity.HIGH,
        });
        suspiciousPoints.push(`诊断名称变化模式值得关注`);
      }

      // 4. 检查入院诊断是否过于简单（如仅"症状"）而出院诊断很具体
      if (isOverlyGenericDiagnosis(patient.admitDiag!.name) && !isOverlyGenericDiagnosis(patient.dischargeDiag!.name)) {
        violations.push({
          type: 'diagnosis_generic_to_specific',
          message: `入院诊断 "${patient.admitDiag!.name}" 过于笼统，出院诊断 "${patient.dischargeDiag!.name}" 过于具体，时序不够合理`,
          severity: RuleSeverity.MEDIUM,
        });
        suspiciousPoints.push(`诊断细化程度变化异常`);
      }

      // 5. 检查诊断时间间隔（出院诊断时间是否接近或早于入院）
      if (patient.dischargeDiag!.time && patient.admitDiag!.time) {
        const dischargeTime = new Date(patient.dischargeDiag!.time);
        const admitTime = new Date(patient.admitDiag!.time);

        // 出院诊断时间不应早于入院时间
        if (dischargeTime < admitTime) {
          violations.push({
            type: 'diagnosis_time_anomaly',
            message: `出院诊断时间 (${patient.dischargeDiag!.time}) 早于入院时间 (${patient.admitDiag!.time})`,
            severity: RuleSeverity.CRITICAL,
          });
          suspiciousPoints.push(`出院诊断时间早于入院，时间逻辑异常`);
        }
      }

      // 计算总体结果
      if (violations.length === 0) {
        return {
          passed: true,
          ruleId: 'DIAG_POSTPONEMENT_001',
          message: '诊断后置检查通过',
          details: {
            admissionDiagnosis: patient.admitDiag!.name,
            dischargeDiagnosis: patient.dischargeDiag!.name,
            severityComparison: comparison,
            isValid: true,
          },
        };
      }

      return {
        passed: false,
        ruleId: 'DIAG_POSTPONEMENT_001',
        message: `发现 ${violations.length} 处诊断后置可疑点`,
        violations,
        details: {
          admissionDiagnosis: patient.admitDiag!.name,
          dischargeDiagnosis: patient.dischargeDiag!.name,
          severityComparison: comparison,
          suspiciousPoints,
          violationCount: violations.length,
          isSuspicious: true,
        },
      };
    },
  };
}

/**
 * 比较诊断严重度
 */
function compareDiagnosisSeverity(
  admissionDiag: Diagnosis,
  dischargeDiag: Diagnosis,
  config: DiagnosisSeverityConfig
): SeverityComparisonResult {
  const getSeverity = (diagName: string): 'MILD' | 'MODERATE' | 'SEVERE' | 'CRITICAL' | 'UNKNOWN' => {
    // 精确匹配
    if (config.commonDiseaseSeverity[diagName]) {
      return config.commonDiseaseSeverity[diagName];
    }

    // 模糊匹配（检查关键词）
    for (const [disease, severity] of Object.entries(config.commonDiseaseSeverity)) {
      if (diagName.includes(disease)) {
        return severity;
      }
    }

    return 'UNKNOWN';
  };

  const admissionSeverity = getSeverity(admissionDiag.name);
  const dischargeSeverity = getSeverity(dischargeDiag.name);

  // 计算严重度增加级别
  const severityLevelMap: Record<string, number> = {
    MILD: 1,
    MODERATE: 2,
    SEVERE: 3,
    CRITICAL: 4,
    UNKNOWN: 0,
  };

  const severityIncrease = severityLevelMap[dischargeSeverity] - severityLevelMap[admissionSeverity];

  // 检测高风险病种
  const highRiskDiagnoses = config.highRiskDiagnoses.filter((highRisk) =>
    dischargeDiag.name.includes(highRisk)
  );

  // 生成可能的原因
  const possibleReasons: string[] = [];
  if (severityIncrease > 0) {
    possibleReasons.push('病情在住院期间恶化');
    possibleReasons.push('入院时未能准确诊断');
  }
  if (highRiskDiagnoses.length > 0) {
    possibleReasons.push('出院诊断新增高风险病种');
  }

  return {
    admissionSeverity,
    dischargeSeverity,
    severityIncrease,
    highRiskDiagnoses,
    possibleReasons,
  };
}

/**
 * 检查诊断名称变化是否可疑
 */
function isSuspiciousDiagnosisChange(admissionName: string, dischargeName: string): boolean {
  // 检查是否匹配可疑变化模式
  const suspiciousChangePatterns = [
    { from: '感冒', to: '肺炎' },
    { from: '胃肠炎', to: '肠穿孔' },
    { from: '外伤', to: '多发骨折' },
    { from: '腹痛', to: '恶性肿瘤' },
    { from: '发热', to: '白血病' },
    { from: '咳嗽', to: '肺结核' },
    { from: '头痛', to: '脑肿瘤' },
    { from: '腰痛', to: '肾癌' },
    { from: '胸痛', to: '心肌梗死' },
  ];

  for (const pattern of suspiciousChangePatterns) {
    if (admissionName.includes(pattern.from) && dischargeName.includes(pattern.to)) {
      return true;
    }
  }

  // 检查是否从非特异性诊断变为特异性诊断（如从"症状"变为具体疾病）
  const genericKeywords = ['症状', '体征', '不适', '原因待查', '待查', '所示'];
  const specificKeywords = ['炎', '肿瘤', '癌', '综合征', '功能障碍'];

  const isGenericToSpecific =
    genericKeywords.some((k) => admissionName.includes(k)) &&
    specificKeywords.some((k) => dischargeName.includes(k));

  return isGenericToSpecific;
}

/**
 * 检查诊断是否过于笼统
 */
function isOverlyGenericDiagnosis(diagnosisName: string): boolean {
  const genericKeywords = ['症状', '体征', '不适', '原因待查', '待查', '所示', '性质待定', '可能'];
  return genericKeywords.some((k) => diagnosisName.includes(k)) && diagnosisName.length < 8;
}

/**
 * 诊断后置检测报告
 */
export interface DiagnosisPostponementReport {
  ruleId: string;
  ruleName: string;
  passed: boolean;
  admissionDiagnosis: string;
  dischargeDiagnosis: string;
  severityComparison: SeverityComparisonResult;
  violations: Violation[];
  suspiciousPoints: string[];
  violationCount: number;
}

/**
 * 从规则结果中提取诊断后置报告
 */
export function extractDiagnosisPostponementReport(result: RuleResult): DiagnosisPostponementReport {
  const details = result.details as {
    admissionDiagnosis: string;
    dischargeDiagnosis: string;
    severityComparison: SeverityComparisonResult;
    suspiciousPoints?: string[];
    violationCount?: number;
  };

  return {
    ruleId: result.ruleId,
    ruleName: '诊断后置检测规则',
    passed: result.passed,
    admissionDiagnosis: details?.admissionDiagnosis || '',
    dischargeDiagnosis: details?.dischargeDiagnosis || '',
    severityComparison: details?.severityComparison || {
      admissionSeverity: 'UNKNOWN',
      dischargeSeverity: 'UNKNOWN',
      severityIncrease: 0,
      highRiskDiagnoses: [],
      possibleReasons: [],
    },
    violations: result.violations || [],
    suspiciousPoints: details?.suspiciousPoints || [],
    violationCount: details?.violationCount || (result.violations?.length || 0),
  };
}
