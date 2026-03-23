/**
 * 规则模块导出
 * 包含所有规则的实现
 */

// 费用倒挂检测规则
export { createCostInversionRule, extractCostInversionReport, CostInversionReport, CostInversionConfig, DEFAULT_COST_INVERSION_CONFIG } from './cost-inversion.rule';

// 诊断后置检测规则
export { createDiagnosisPostponementRule, extractDiagnosisPostponementReport, DiagnosisPostponementReport, DiagnosisSeverityConfig, DEFAULT_DIAGNOSIS_POSTPONEMENT_CONFIG } from './diagnosis-postponement.rule';

// 时空跳跃检测规则
export {
  createTimeJumpRule,
  extractTimeJumpReport,
  TimeJumpReport,
  TimeJumpConfig,
  DEFAULT_TIME_JUMP_CONFIG,
  TimeJumpViolation,
  TimeJumpDetail,
  TimePoint,
  detectTimeJumpIndex,
} from './time-jump.rule';

// 诊断-治疗匹配规则
export {
  createDiagnosisTreatmentMatchRule,
  extractDiagnosisTreatmentMatchReport,
  DiagnosisTreatmentMatchReport,
  DiagnosisTreatmentMatchConfig,
  DEFAULT_DIAGNOSIS_TREATMENT_MATCH_CONFIG,
  MatchScoreDetail,
  DiagnosisProcedureKnowledgeBase,
  DEFAULT_DIAGNOSIS_PROCEDURE_KNOWLEDGE_BASE,
} from './diagnosis-treatment-match.rule';

// 风险评分模型
export {
  RiskScorer,
  RiskScorerFactory,
  RiskScorerConfig,
  DEFAULT_RISK_SCORER_CONFIG,
  RiskScoreDetail,
  RiskFactor,
  RuleResultDimension,
  ComprehensiveRiskScore,
  RiskDimensionScore,
} from '../RiskScorer';
