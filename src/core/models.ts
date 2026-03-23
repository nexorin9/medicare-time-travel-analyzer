/**
 * 医保结算时间旅行分析器 - 核心数据模型
 * 定义患者记录、费用明细、诊断、手术、结算记录等核心数据结构
 */

/**
 * 科室枚举
 */
export enum DepartmentType {
  INTERNAL = 'INTERNAL',      // 内科
  SURGERY = 'SURGERY',        // 外科
  ICU = 'ICU',                // ICU
  EMERGENCY = 'EMERGENCY',    // 急诊
  OBSTRICS = 'OBSTRICS',      // 妇产科
  PEDIATRICS = 'PEDIATRICS',  // 儿科
  OTHER = 'OTHER',            // 其他
}

/**
 * 费用类别枚举
 */
export enum ChargeCategory {
  CHECKUP = 'CHECKUP',    // 检查
  TREATMENT = 'TREATMENT',// 治疗
  MEDICINE = 'MEDICINE',  // 药品
  MATERIAL = 'MATERIAL',  // 材料
  ROOM = 'ROOM',          // 住院费用
  NURSING = 'NURSING',    // 护理
  OTHER = 'OTHER',        // 其他
}

/**
 * 诊断类型枚举
 */
export enum DiagnosisType {
  ADMISSION = 'ADMISSION',      // 入院诊断
  IN_HOSPITAL = 'IN_HOSPITAL',  // 住院期间补充诊断
  DISCHARGE = 'DISCHARGE',      // 出院诊断
  FINAL = 'FINAL',              // 最终诊断
}

/**
 * 手术类别枚举
 */
export enum ProcedureCategory {
  SURGICAL = 'SURGICAL',      // 手术
  MINIMALLY_INVASIVE = 'MINIMALLY_INVASIVE', // 微创
  OPERATING = 'OPERATING',    // 操作
  OTHER = 'OTHER',
}

/**
 * 风险等级枚举
 */
export enum RiskLevel {
  LOW = 'LOW',       // 低风险
  MEDIUM = 'MEDIUM', // 中风险
  HIGH = 'HIGH',     // 高风险
}

/**
 * 基础时间范围
 */
export interface TimeRange {
  start: string;  // ISO 8601 格式
  end: string;    // ISO 8601 格式
}

/**
 * 患者基本信息
 */
export interface PatientBasicInfo {
  patientId: string;      // 患者ID（脱敏）
  name: string;           // 姓名（脱敏）
  gender: 'MALE' | 'FEMALE' | 'UNKNOWN';
  age: number;
  ageUnit: 'YEAR' | 'MONTH' | 'DAY';
  idCard: string;         // 身份证号（加密存储）
  contact: string;        // 联系方式
}

/**
 * 患者记录 - 核心数据结构
 */
export interface PatientRecord {
  // 基本信息
  patientInfo: PatientBasicInfo;

  // 住院时间
  admissionTime: string;      // 入院时间
  dischargeTime: string;      // 出院时间
  hospitalStayDays: number;   // 住院天数

  // 诊断信息
  admitDiag?: Diagnosis;              // 入院诊断
  dischargeDiag?: Diagnosis;          // 出院诊断
  inHospitalDiags: Diagnosis[];       // 住院期间补充诊断
  finalDiags: Diagnosis[];            // 最终诊断列表

  // 手术信息
  procedures: Procedure[];            // 手术/操作记录
  mainProcedure?: Procedure;          // 主手术

  // 费用信息
  totalCharges: number;               // 总费用
  chargeItems: ChargeItem[];          // 费用明细列表

  // 科室信息
  mainDept: DepartmentType;           // 主诊科室
  admitDept: DepartmentType;          // 入院科室
  dischargeDept: DepartmentType;      // 出院科室

  // 生命体征记录
  vitalSigns: VitalSignRecord[];      // 生命体征记录

  // 其他信息
  admissionType: 'EMERGENCY' | 'URGENT' | 'ELECTIVE' | 'OBLASTRIC'; // 入院方式
  dischargeStatus: 'CURED' | 'IMPROVED' | 'UNCURED' | 'DIED' | 'TRANSFERRED'; // 出院情况

  // 元数据
  recordId: string;                   // 记录ID
  createdAt: string;                  // 创建时间
  updatedAt: string;                  // 更新时间
}

/**
 * 费用明细
 */
export interface ChargeItem {
  itemId: string;                     // 明细ID
  itemCode: string;                   // 项目编码
  itemName: string;                   // 项目名称
  category: ChargeCategory;           // 费用类别
  unitPrice: number;                  // 单价
  quantity: number;                   // 数量
  totalCost: number;                  // 总价
  chargeTime: string;                 // 费用发生时间
  dept: DepartmentType;               // 执行科室
  operator: string;                   // 操作人（脱敏）
  isDruggable: boolean;               // 是否可纳入医保报销
  druggableRate?: number;             // 报销比例
}

/**
 * 诊断记录（ICD-10 编码）
 */
export interface Diagnosis {
  code: string;                       // ICD-10 代码
  name: string;                       // 诊断名称
  time: string;                       // 诊断时间
  type: DiagnosisType;                // 诊断类型
  dept?: DepartmentType;              // 诊断科室
  severity?: 'MILD' | 'MODERATE' | 'SEVERE' | 'CRITICAL'; // 严重程度
  isMain: boolean;                    // 是否为主要诊断
  confidence?: number;                // 诊断置信度（模拟数据用）
}

/**
 * 手术记录（ICD-9-CM3 编码）
 */
export interface Procedure {
  code: string;                       // ICD-9-CM3 代码
  name: string;                       // 手术名称
  time: string;                       // 手术时间
  category: ProcedureCategory;        // 手术类别
  dept: DepartmentType;               // 执行科室
  surgeon: string;                    // 主刀医生（脱敏）
  assistant?: string;                 // 助手（脱敏）
  duration?: number;                  // 手术时长（分钟）
  anesthesiaType?: 'LOCAL' | 'SPINAL' | 'GENERAL' | '其他'; // 麻醉方式
  isEmergency: boolean;               // 是否急诊手术
  outcome?: 'SUCCESS' | 'COMPLICATION' | 'DEATH'; // 手术结果
  confidence?: number;                // 记录置信度（模拟数据用）
}

/**
 * 结算记录（DRG/DIP 相关）
 */
export interface SettlementRecord {
  settlementId: string;               // 结算ID
  settlementTime: string;             // 结算时间
  drgGroup?: string;                  // DRG 组别
  driWeight?: number;                 // DIP 权重
  totalCost: number;                  // 总费用
  medicareCost: number;               // 医保报销金额
  patientPay: number;                 // 患者自付金额
  diagnosisCodes: string[];           // 关联诊断编码
  procedureCodes: string[];           // 关联手术编码
  calculationMethod: 'DRG' | 'DIP' | 'FEE_FOR_SERVICE'; // 结算方式
  status: 'COMPLETED' | 'PENDING' | 'REJECTED' | 'REVERSED'; // 结算状态
  auditResult?: SettlementAuditResult; // 审核结果
}

/**
 * 结算审核结果
 */
export interface SettlementAuditResult {
  auditor: string;                    // 审核人
  auditTime: string;                  // 审核时间
  status: 'PASS' | 'REVIEW' | 'REJECT'; // 审核状态
  notes?: string;                     // 审核意见
  riskFlags: RiskFlag[];              // 风险标记
}

/**
 * 风险标记
 */
export interface RiskFlag {
  code: string;                       // 风险代码
  message: string;                    // 风险描述
  level: RiskLevel;                   // 风险等级
  source: 'RULE_ENGINE' | 'LLM_ANALYSIS' | 'MANUAL_REVIEW'; // 风险来源
}

/**
 * 生命体征记录
 */
export interface VitalSignRecord {
  time: string;                       // 记录时间
  bodyTemperature?: number;           // 体温 (°C)
  systolicPressure?: number;          // 收缩压 (mmHg)
  diastolicPressure?: number;         // 舒张压 (mmHg)
  heartRate?: number;                 // 心率 (bpm)
  respiratoryRate?: number;           // 呼吸频率 (rpm)
  oxygenSaturation?: number;          // 血氧饱和度 (%)
}

/**
 * 数据验证结果
 */
export interface ValidationReport {
  isValid: boolean;                   // 总体是否通过
  fileId: string;                     // 文件ID
  recordsValidated: number;           // 验证记录数
  errors: ValidationError[];          // 错误列表
  warnings: ValidationWarning[];      // 警告列表
}

/**
 * 验证错误
 */
export interface ValidationError {
  field: string;                      // 字段名
  message: string;                    // 错误信息
  severity: 'ERROR' | 'FATAL';        // 错误级别
  recordId?: string;                  // 记录ID
}

/**
 * 验证警告
 */
export interface ValidationWarning {
  field: string;                      // 字段名
  message: string;                    // 警告信息
  recordId?: string;
}

/**
 * 规则引擎规则接口
 */
export interface Rule {
  id: string;                         // 规则ID
  name: string;                       // 规则名称
  category: RuleCategory;             // 规则类别
  severity: RuleSeverity;             // 规则严重度
  check: (patient: PatientRecord) => RuleResult; // 检查函数
  description?: string;               // 规则描述
}

/**
 * 规则类别
 */
export enum RuleCategory {
  TIME_LOGIC = 'TIME_LOGIC',          // 时间逻辑
  LOGIC_MATCH = 'LOGIC_MATCH',        // 逻辑匹配
  COST_PATTERN = 'COST_PATTERN',      // 费用模式
  DIAGNOSIS_TREATMENT = 'DIAGNOSIS_TREATMENT', // 诊断-治疗匹配
  OTHER = 'OTHER',
}

/**
 * 规则严重度
 */
export enum RuleSeverity {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL',
}

/**
 * 规则检查结果
 */
export interface RuleResult {
  passed: boolean;                    // 是否通过
  ruleId: string;                     // 规则ID
  message: string;                    // 结果信息
  riskLevel?: RiskLevel;              // 风险等级
  details?: Record<string, any>;      // 详细信息
  violations?: Violation[];           // 违反项
}

/**
 * 违反项
 */
export interface Violation {
  type: string;                       // 违反类型
  message: string;                    // 违反描述
  severity: RuleSeverity;
}

/**
 * LLM 分析结果
 */
export interface LLMAnalysisResult {
  analysisId: string;                 // 分析ID
  patientId: string;                  // 患者ID
  analysisTime: string;               // 分析时间
  summary: string;                    // 总结
  suspiciousPoints: SuspiciousPoint[]; // 可疑点列表
  illicitPatterns: IllicitPattern[];  // 造假模式
  suggestions: string[];              // 整改建议
  riskScore: number;                  // 风险评分 (0-100)
  riskLevel: RiskLevel;               // 风险等级
  confidence?: number;                // 分析置信度
}

/**
 * 可疑点
 */
export interface SuspiciousPoint {
  category: 'TIME_ANOMALY' | 'LOGIC_INCONSISTENCY' | 'COST_ANOMALY' | 'DIAGNOSIS_ANOMALY';
  description: string;
  severity: RiskLevel;
  relatedFields: string[];            // 相关字段
}

/**
 * 造假模式
 */
export interface IllicitPattern {
  patternType: 'cost_inversion' | 'diagnosis_postponement' | 'time_spoofing' | 'loginflation';
  description: string;
  evidence: string[];
  confidence: number;
}

/**
 * 风险评分详情
 */
export interface RiskScoreDetail {
  overallScore: number;               // 综合评分 (0-100)
  breakdown: {
    timeAnomalyScore: number;         // 时间异常分 (0-100)
    logicInconsistencyScore: number;  // 逻辑不一致分 (0-100)
    llmAssessmentScore: number;       // LLM评估分 (0-100)
  };
  riskLevel: RiskLevel;               // 综合风险等级
  factors: RiskFactor[];              // 影响因素
}

/**
 * 风险影响因素
 */
export interface RiskFactor {
  name: string;                       // 因素名称
  impact: 'POSITIVE' | 'NEGATIVE';    // 影响方向
  weight: number;                     // 权重
  value: number;                      // 值
}

/**
 * 模拟数据配置
 */
export interface MockDataConfig {
  // 数据规模
  patientCount: number;               // 患者数量
  normalRatio: number;                // 正常数据比例 (0-1)

  // 异常场景配置
  anomalyConfig: {
    costInversionRatio: number;       // 费用倒挂比例
    diagnosisPostponementRatio: number; // 诊断后置比例
    timeJumpRatio: number;            // 时空跳跃比例
    timestampErrorRatio: number;      // 时间戳错误比例
  };

  // 时间范围
  startDate: string;                  // 模拟数据起始日期
  endDate: string;                    // 模拟数据结束日期

  // 科室分布
  deptDistribution: Record<DepartmentType, number>; // 各科室患者分布比例

  // 设定文件
  enableVitalSigns: boolean;          // 是否生成生命体征
  enableProcedures: boolean;          // 是否生成手术记录
  enableDetailedCharges: boolean;     // 是否生成详细费用明细
}

/**
 * 异常注入类型枚举
 */
export enum TimeAnomalyType {
  COST_INVERSION = 'cost_inversion',          // 费用倒挂
  DIAGNOSIS_POSTPONEMENT = 'diagnosis_postponement', // 诊断后置
  TIME_JUMP = 'time_jump',                    // 时空跳跃
  TIMESTAMP_ERROR = 'timestamp_error',        // 时间戳错误
}

/**
 * 注入强度枚举
 */
export enum InjectionIntensity {
  LOW = 'LOW',        // 低强度：轻微异常
  MEDIUM = 'MEDIUM',  // 中强度：明显异常
  HIGH = 'HIGH',      // 高强度：严重异常
}

/**
 * 异常注入配置
 */
export interface AnomalyInjectionConfig {
  costInversionRatio?: number;          // 费用倒挂比例
  diagnosisPostponementRatio?: number;  // 诊断后置比例
  timeJumpRatio?: number;               // 时空跳跃比例
  timestampErrorRatio?: number;         // 时间戳错误比例
  maxInjectionCount?: number;           // 最大注入数量
  enabled?: boolean;                    // 是否启用
}

/**
 * 数据导入导出格式
 */
export interface ExportedData {
  version: string;                    // 数据格式版本
  exportedAt: string;                 // 导出时间
  records: PatientRecord[];           // 患者记录列表
  metadata?: Record<string, any>;     // 元数据
}

/**
 * 分析结果
 */
export interface AnalysisResult {
  reportId: string;                   // 报告ID
  analyzeTime: string;                // 分析时间
  totalPatients: number;              // 分析患者总数
  summary: AnalysisSummary;           // 摘要
  patientResults: PatientAnalysisResult[]; // 各患者分析结果
  rulesTriggered: string[];           // 被触发的规则
}

/**
 * 患者分析结果
 */
export interface PatientAnalysisResult {
  patientId: string;
  overallRiskScore: number;
  riskLevel: RiskLevel;
  ruleViolations: RuleResult[];
  llmAnalysis?: LLMAnalysisResult;
  isValid: boolean;
}

/**
 * 分析摘要
 */
export interface AnalysisSummary {
  totalRecords: number;
  highRiskCount: number;
  mediumRiskCount: number;
  lowRiskCount: number;
  validRecords: number;
  invalidRecords: number;
  highRiskPatients: string[];
}
