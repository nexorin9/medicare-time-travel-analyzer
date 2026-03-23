/**
 * 诊断-治疗匹配规则
 * 基于医疗知识库，检查主要诊断与主要手术是否匹配（如阑尾炎对应阑尾切除术）
 * 检查手术科室与诊断科室是否匹配
 */

import {
  PatientRecord,
  Rule,
  RuleResult,
  RuleCategory,
  RuleSeverity,
  Violation,
  DepartmentType,
  Diagnosis,
  Procedure,
} from '../models';

/**
 * 诊断-手术匹配知识库
 * 键为诊断关键词，值为对应的手术关键词列表
 */
export interface DiagnosisProcedureKnowledgeBase {
  // 常见疾病-手术映射
  diagnosisProcedureMap: Record<string, string[]>;
  // 科室-手术科室匹配映射
  deptProcedureMap: Record<DepartmentType, string[]>;
  // 高风险不匹配模式（诊断与手术明显不相关）
  highRiskMismatchPatterns: { diagnosisKeyword: string; procedureKeyword: string }[];
}

/**
 * 诊断-治疗匹配规则配置
 */
export interface DiagnosisTreatmentMatchConfig {
  // 匹配知识库
  knowledgeBase: DiagnosisProcedureKnowledgeBase;
  // 匹配度阈值（低于此值视为不匹配）
  matchThreshold: number;
  // 是否启用科室匹配检查
  enableDeptMatch: boolean;
  // 是否启用高风险模式检测
  enableHighRiskDetection: boolean;
}

/**
 * 默认诊断-手术知识库
 * 基于常见临床路径和ICD-9-CM3手术编码规律
 */
export const DEFAULT_DIAGNOSIS_PROCEDURE_KNOWLEDGE_BASE: DiagnosisProcedureKnowledgeBase = {
  diagnosisProcedureMap: {
    // 消化系统
    '胃炎': ['胃镜检查', '胃部手术'],
    '胃溃疡': ['胃部分切除', '胃大部切除'],
    '胃癌': ['胃癌根治', '胃全切', '胃部分切除'],
    '肠炎': ['肠镜检查', '肠段切除'],
    '肠梗阻': ['肠管探查', '肠管松解', '肠段切除'],
    '肠穿孔': ['肠穿孔修补', '肠段切除'],
    '胆囊炎': ['胆囊切除', '腹腔镜胆囊切除'],
    '胆结石': ['胆囊切除', '胆管探查'],
    '肝炎': ['肝功能检查', '肝部分切除'],
    '肝囊肿': ['肝囊肿切除', '肝部分切除'],
    '肝癌': ['肝癌根治', '肝部分切除', '肝全切'],
    '阑尾炎': ['阑尾切除', '腹腔镜阑尾切除'],
    // 呼吸系统
    '肺炎': ['抗感染治疗', '胸腔闭式引流'],
    '支气管炎': ['支气管镜检查', '雾化治疗'],
    '肺结核': ['抗结核治疗', '肺段切除'],
    '肺癌': ['肺癌根治', '肺叶切除', '全肺切除'],
    '肺脓肿': ['脓肿引流', '肺部分切除'],
    '气胸': ['胸腔闭式引流', '肺大疱切除'],
    // 心血管系统
    '冠心病': ['冠脉造影', '冠脉搭桥', 'PCI术'],
    '心肌梗死': ['冠脉造影', '冠脉搭桥', 'PCI术', 'ECMO'],
    '心衰': ['心脏彩超', '心包穿刺'],
    '心律失常': ['心电图检查', '射频消融', '起搏器植入'],
    '高血压': ['血压监测', '肾动脉交感消融'],
    '主动脉瘤': ['主动脉置换', '主动脉支架植入'],
    // 泌尿系统
    '肾炎': ['肾功能检查', '肾活检'],
    '肾结石': ['碎石术', '输尿管镜取石', '肾造瘘'],
    '肾囊肿': ['肾囊肿切除', '腹腔镜肾囊肿剥除'],
    '肾癌': ['肾癌根治', '肾部分切除'],
    '前列腺炎': ['前列腺按摩', '前列腺切除'],
    '前列腺增生': ['前列腺切除', '经尿道前列腺电切'],
    '膀胱炎': ['膀胱镜检查', '膀胱手术'],
    '膀胱癌': ['膀胱部分切除', '全膀胱切除'],
    // 骨科
    '骨折': ['切开复位', '内固定', '外固定'],
    '关节炎': ['关节镜检查', '关节置换', '关节融合'],
    '腰椎间盘突出': ['椎间盘切除', '椎体融合', '微创手术'],
    '脊柱侧弯': ['脊柱矫正', '椎体融合'],
    '骨质疏松': ['骨密度检查', '椎体成形'],
    '肩周炎': ['肩关节镜', '肩袖修复'],
    // 妇产科
    '子宫肌瘤': ['子宫肌瘤剔除', '子宫切除'],
    '卵巢囊肿': ['卵巢囊肿剔除', '卵巢部分切除'],
    '子宫内膜异位症': ['子宫内膜切除', '子宫切除'],
    '宫颈癌': ['宫颈癌根治', '子宫全切'],
    '卵巢癌': ['卵巢癌根治', '全子宫双附件切除'],
    '妊娠合并症': ['剖宫产', '引产', '宫缩监护'],
    // 儿科
    '疝气': ['疝修补', '腹腔镜疝修补'],
    '包茎': ['包皮环切'],
    '隐睾': ['睾丸下降固定'],
    '先天性心脏病': ['心脏矫治', '介入封堵', '开胸手术'],
    // 眼科
    '白内障': ['白内障摘除', '人工晶体植入'],
    '青光眼': ['青光眼手术', '激光治疗'],
    '近视': ['近视矫正', '激光手术'],
    '视网膜病变': ['视网膜修补', '激光光凝'],
    // 耳鼻喉科
    '扁桃体炎': ['扁桃体切除'],
    '鼻窦炎': ['鼻窦手术', '鼻内镜手术'],
    '中耳炎': ['乳突切除', '鼓室成形'],
    '声带息肉': ['声带手术', '喉镜手术'],
    // 皮肤科
    '皮肤癌': ['皮肤切除', '皮瓣移位'],
    '黑色素瘤': ['广泛切除', '淋巴结清扫'],
    '严重烧伤': ['植皮', '焦痂切开'],
  },
  deptProcedureMap: {
    [DepartmentType.INTERNAL]: ['胃镜', '肠镜', '支气管镜', '心脏彩超', '抗感染', '血压监测', '肝功能检查', '肾功能检查', '内镜'],
    [DepartmentType.SURGERY]: ['切除', '切除术', '修补', '成形', '复位', '固定', '置换', '搭桥', '介入', '腔镜'],
    [DepartmentType.ICU]: ['ECMO', '呼吸机', 'CRRT', 'IABP', '生命支持'],
    [DepartmentType.EMERGENCY]: ['清创', '缝合', '抢救', '急救'],
    [DepartmentType.OBSTRICS]: ['剖宫产', '引产', '子宫', '卵巢', '分娩'],
    [DepartmentType.PEDIATRICS]: ['新生儿', '儿童', '婴儿', '先天性'],
    [DepartmentType.OTHER]: ['检查', '治疗', '观察'],
  },
  highRiskMismatchPatterns: [
    { diagnosisKeyword: '癌症', procedureKeyword: '活检' },
    { diagnosisKeyword: '恶性肿瘤', procedureKeyword: '活检' },
    { diagnosisKeyword: '心肌梗死', procedureKeyword: '胃镜' },
    { diagnosisKeyword: '中风', procedureKeyword: '阑尾切除' },
    { diagnosisKeyword: '肺炎', procedureKeyword: '剖宫产' },
    { diagnosisKeyword: '骨折', procedureKeyword: '心脏搭桥' },
    { diagnosisKeyword: '糖尿病', procedureKeyword: '白内障' },
    { diagnosisKeyword: '高血压', procedureKeyword: '阑尾切除' },
  ],
};

/**
 * 默认配置
 */
export const DEFAULT_DIAGNOSIS_TREATMENT_MATCH_CONFIG: DiagnosisTreatmentMatchConfig = {
  knowledgeBase: DEFAULT_DIAGNOSIS_PROCEDURE_KNOWLEDGE_BASE,
  matchThreshold: 0.3,
  enableDeptMatch: true,
  enableHighRiskDetection: true,
};

/**
 * 匹配度计算结果
 */
export interface MatchScoreDetail {
  diagnosis: string;
  procedure: string;
  keywordMatchScore: number; // 关键词匹配分 (0-1)
  deptMatchScore: number;    // 科室匹配分 (0-1)
  overallScore: number;      // 综合匹配分 (0-1)
  matchedKeywords: string[]; // 匹配的关键词
  deptMatched: boolean;      // 科室是否匹配
}

/**
 * 诊断-治疗匹配规则报告
 */
export interface DiagnosisTreatmentMatchReport {
  ruleId: string;
  ruleName: string;
  passed: boolean;
  diagnosis: string;
  procedure: string;
  matchScore: number;
  scoreDetail: MatchScoreDetail;
  violations: Violation[];
  isHighRisk: boolean;
  highRiskReason?: string;
}

/**
 * 计算诊断与手术的匹配度
 * 通过关键词匹配和科室匹配进行综合评分
 *
 * @param diagnosis 诊断记录
 * @param procedure 手术记录
 * @param knowledgeBase 知识库
 * @param enableDeptMatch 是否启用科室匹配
 * @returns 匹配度详情
 */
function calculateMatchScore(
  diagnosis: Diagnosis,
  procedure: Procedure,
  knowledgeBase: DiagnosisProcedureKnowledgeBase,
  enableDeptMatch: boolean
): MatchScoreDetail {
  const diagName = diagnosis.name;
  const procName = procedure.name;

  // 提取诊断关键词（去除常见后缀）
  const diagKeywords = extractKeywords(diagName);

  // 1. 计算关键词匹配分
  let matchedKeywords: string[] = [];
  let keywordMatchScore = 0;

  for (const dKey of diagKeywords) {
    for (const pKey of knowledgeBase.diagnosisProcedureMap[dKey] || []) {
      if (procName.includes(pKey)) {
        matchedKeywords.push(pKey);
        keywordMatchScore += 0.2; // 每个匹配的关键词加0.2
      }
    }
  }

  // 关键词匹配分上限为1.0
  keywordMatchScore = Math.min(keywordMatchScore, 1.0);

  // 2. 计算科室匹配分
  let deptMatchScore = 0;
  let deptMatched = false;

  if (enableDeptMatch) {
    const expectedDepts = knowledgeBase.deptProcedureMap[procedure.dept] || [];
    for (const expected of expectedDepts) {
      if (procName.includes(expected)) {
        deptMatchScore = 0.8;
        deptMatched = true;
        break;
      }
    }

    // 如果手术名称包含科室关键词，提高科室匹配分
    if (procedure.dept === DepartmentType.INTERNAL && /内镜|造影|检查/i.test(procName)) {
      deptMatchScore = 1.0;
      deptMatched = true;
    }
    if (procedure.dept === DepartmentType.SURGERY && /切除|修补|成形|复位|置换/i.test(procName)) {
      deptMatchScore = 1.0;
      deptMatched = true;
    }
    if (procedure.dept === DepartmentType.ICU && /ECMO|呼吸机|CRRT/i.test(procName)) {
      deptMatchScore = 1.0;
      deptMatched = true;
    }
  }

  // 3. 计算综合匹配分
  // 关键词匹配权重 0.7，科室匹配权重 0.3
  const overallScore = keywordMatchScore * 0.7 + deptMatchScore * 0.3;

  return {
    diagnosis: diagName,
    procedure: procName,
    keywordMatchScore,
    deptMatchScore,
    overallScore,
    matchedKeywords,
    deptMatched,
  };
}

/**
 * 提取诊断名称中的关键词
 * 去除常见修饰词和后缀
 */
function extractKeywords(name: string): string[] {
  const keywords: string[] = [];

  // 常见需要去除的修饰词
  const removeWords = [
    '急', '慢性', '急慢性', '良', '恶性', '原发', '继发',
    '先天性', '后天性', '单纯性', '继发性', '早期', '晚期',
    '轻度', '中度', '重度', '任一', '双侧', '单侧', '复发'
  ];

  let cleanName = name;
  for (const word of removeWords) {
    cleanName = cleanName.replace(word, '');
  }

  // 分割关键词
  // 按中文分词简单处理（按字拆分后组合）
  const chars = cleanName.split('');
  for (let i = 0; i < chars.length; i++) {
    // 提取2-3字的关键词
    if (i < chars.length - 1) {
      const twoChar = chars[i] + chars[i + 1];
      if (/[a-zA-Z0-9\u4e00-\u9fa5]+/.test(twoChar)) {
        keywords.push(twoChar);
      }
    }
    if (i < chars.length - 2) {
      const threeChar = chars[i] + chars[i + 1] + chars[i + 2];
      if (/[a-zA-Z0-9\u4e00-\u9fa5]+/.test(threeChar)) {
        keywords.push(threeChar);
      }
    }
  }

  // 去重
  return [...new Set(keywords)];
}

/**
 * 检查是否存在高风险不匹配模式
 */
function checkHighRiskMismatch(
  diagnosisName: string,
  procedureName: string,
  knowledgeBase: DiagnosisProcedureKnowledgeBase
): { isHighRisk: boolean; reason: string } {
  for (const pattern of knowledgeBase.highRiskMismatchPatterns) {
    if (diagnosisName.includes(pattern.diagnosisKeyword) && procedureName.includes(pattern.procedureKeyword)) {
      return {
        isHighRisk: true,
        reason: `诊断 "${diagnosisName}" 与手术 "${procedureName}" 不匹配：${pattern.diagnosisKeyword} 通常不进行 ${pattern.procedureKeyword} 手术`,
      };
    }
  }

  // 额外的高风险检查
  // 1. 恶性肿瘤进行活检而非根治手术
  if ((diagnosisName.includes('癌') || diagnosisName.includes('肿瘤') || diagnosisName.includes('恶性')) &&
      procedureName.includes('活检')) {
    return {
      isHighRisk: true,
      reason: `恶性肿瘤诊断 "${diagnosisName}" 仅进行活检，未进行根治手术，建议核实`,
    };
  }

  // 2. 心血管疾病进行 unrelated 手术
  if (diagnosisName.includes('心肌梗死') && !procedureName.includes('心脏') && !procedureName.includes('冠脉')) {
    return {
      isHighRisk: true,
      reason: `心肌梗死患者进行非心脏手术 "${procedureName}"，风险较高`,
    };
  }

  // 3. 脑卒中进行非神经科手术
  if (diagnosisName.includes('中风') || diagnosisName.includes('脑卒中') ||
      diagnosisName.includes('脑梗') || diagnosisName.includes('脑出血')) {
    if (!procedureName.includes('神经') && !procedureName.includes('开颅') && !procedureName.includes('血管')) {
      return {
        isHighRisk: true,
        reason: `脑卒中患者进行非神经科手术 "${procedureName}"，需评估手术风险`,
      };
    }
  }

  return { isHighRisk: false, reason: '' };
}

/**
 * 创建诊断-治疗匹配规则
 * 基于医疗知识库，检查主要诊断与主要手术是否匹配
 *
 * @param config 匹配规则配置
 * @returns Rule 规则对象
 */
export function createDiagnosisTreatmentMatchRule(
  config: DiagnosisTreatmentMatchConfig = DEFAULT_DIAGNOSIS_TREATMENT_MATCH_CONFIG
): Rule {
  return {
    id: 'DIAG_TREAT_MATCH_001',
    name: '诊断-治疗匹配规则',
    category: RuleCategory.DIAGNOSIS_TREATMENT,
    severity: RuleSeverity.MEDIUM,
    description: '检查主要诊断与主要手术是否匹配，包括关键词匹配和科室匹配',
    check: (patient: PatientRecord): RuleResult => {
      // 检查是否有主要诊断和主要手术
      if (!patient.dischargeDiag) {
        return {
          passed: true,
          ruleId: 'DIAG_TREAT_MATCH_001',
          message: '无出院诊断记录，跳过检查',
          details: {
            requiredInfo: '出院诊断',
          },
        };
      }

      if (!patient.mainProcedure) {
        return {
          passed: true,
          ruleId: 'DIAG_TREAT_MATCH_001',
          message: '无主要手术记录，跳过检查',
          details: {
            requiredInfo: '主要手术',
          },
        };
      }

      const diagnosis = patient.dischargeDiag;
      const procedure = patient.mainProcedure;

      // 计算匹配度
      const scoreDetail = calculateMatchScore(
        diagnosis,
        procedure,
        config.knowledgeBase,
        config.enableDeptMatch
      );

      // 检查高风险不匹配
      let isHighRisk = false;
      let highRiskReason = '';
      let violations: Violation[] = [];

      if (config.enableHighRiskDetection) {
        const highRiskCheck = checkHighRiskMismatch(
          diagnosis.name,
          procedure.name,
          config.knowledgeBase
        );
        if (highRiskCheck.isHighRisk) {
          isHighRisk = true;
          highRiskReason = highRiskCheck.reason;
          violations.push({
            type: 'high_risk_mismatch',
            message: highRiskCheck.reason,
            severity: RuleSeverity.HIGH,
          });
        }
      }

      // 判断匹配是否通过
      const isMatchPassed = scoreDetail.overallScore >= config.matchThreshold && !isHighRisk;

      // 构建结果
      if (isMatchPassed) {
        return {
          passed: true,
          ruleId: 'DIAG_TREAT_MATCH_001',
          message: `诊断 "${diagnosis.name}" 与手术 "${procedure.name}" 匹配度良好 (得分: ${scoreDetail.overallScore.toFixed(2)})`,
          details: {
            scoreDetail,
            isMatched: true,
          },
        };
      }

      // 生成未通过的详细信息
      if (!isMatchPassed) {
        if (!isHighRisk) {
          violations.push({
            type: 'low_match_score',
            message: `诊断 "${diagnosis.name}" 与手术 "${procedure.name}" 匹配度较低 (得分: ${scoreDetail.overallScore.toFixed(2)}，阈值: ${config.matchThreshold})`,
            severity: RuleSeverity.MEDIUM,
          });
        }

        return {
          passed: false,
          ruleId: 'DIAG_TREAT_MATCH_001',
          message: isHighRisk
            ? `诊断与手术存在高风险不匹配`
            : `诊断与手术匹配度低于阈值`,
          violations,
          details: {
            scoreDetail,
            isHighRisk,
            highRiskReason,
            threshold: config.matchThreshold,
          },
        };
      }

      // 生成报告
      const report: DiagnosisTreatmentMatchReport = {
        ruleId: 'DIAG_TREAT_MATCH_001',
        ruleName: '诊断-治疗匹配规则',
        passed: isMatchPassed,
        diagnosis: diagnosis.name,
        procedure: procedure.name,
        matchScore: scoreDetail.overallScore,
        scoreDetail,
        violations,
        isHighRisk,
        highRiskReason,
      };

      return {
        passed: isMatchPassed,
        ruleId: 'DIAG_TREAT_MATCH_001',
        message: isMatchPassed
          ? `诊断 "${diagnosis.name}" 与手术 "${procedure.name}" 匹配度良好 (得分: ${scoreDetail.overallScore.toFixed(2)})`
          : `诊断与手术匹配度较低 (得分: ${scoreDetail.overallScore.toFixed(2)})`,
        violations,
        details: {
          report,
          scoreDetail,
        },
      };
    },
  };
}

/**
 * 从规则结果中提取诊断-治疗匹配报告
 */
export function extractDiagnosisTreatmentMatchReport(result: RuleResult): DiagnosisTreatmentMatchReport {
  const details = result.details as {
    report?: DiagnosisTreatmentMatchReport;
    scoreDetail?: MatchScoreDetail;
    isHighRisk?: boolean;
    highRiskReason?: string;
  };

  return details.report || {
    ruleId: result.ruleId,
    ruleName: '诊断-治疗匹配规则',
    passed: result.passed,
    diagnosis: details?.scoreDetail?.diagnosis || '',
    procedure: details?.scoreDetail?.procedure || '',
    matchScore: details?.scoreDetail?.overallScore || 0,
    scoreDetail: details?.scoreDetail || {
      diagnosis: '',
      procedure: '',
      keywordMatchScore: 0,
      deptMatchScore: 0,
      overallScore: 0,
      matchedKeywords: [],
      deptMatched: false,
    },
    violations: result.violations || [],
    isHighRisk: details?.isHighRisk || false,
    highRiskReason: details?.highRiskReason || '',
  };
}
