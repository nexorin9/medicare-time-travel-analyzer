/**
 * 医保结算时间旅行分析器 - LLM 分析器
 * 支持多种 LLM API（OpenAI、国内大模型），实现 prompt 模板管理、结果解析、错误处理
 */

import { PatientRecord, LLMAnalysisResult, SuspiciousPoint, IllicitPattern, RiskLevel, Diagnosis } from '../core/models';

/**
 * LLM API 提供商枚举
 */
export enum LLMProvider {
  OPENAI = 'OPENAI',
  ANTHROPIC = 'ANTHROPIC',
  ZHIPU = 'ZHIPU',           // 智谱 AI
  BAIDU = 'BAIDU',           // 文心一言
  DASHSCOPE = 'DASHSCOPE',   // 阿里通义千问
  OWN = 'OWN',               // 本地部署模型
}

/**
 * LLM 消息角色
 */
export enum MessageRole {
  SYSTEM = 'system',
  USER = 'user',
  ASSISTANT = 'assistant',
}

/**
 * LLM 消息条目
 */
export interface LLMMessage {
  role: MessageRole;
  content: string;
}

/**
 * LLM API 调用配置
 */
export interface LLMConfig {
  provider: LLMProvider;
  apiKey?: string;
  endpoint?: string;
  modelName: string;
  temperature?: number;
  maxTokens?: number;
  timeout?: number;
  enableCache?: boolean;
}

/**
 * LLM API 调用响应
 */
export interface LLMResponse {
  success: boolean;
  content?: string;
  error?: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

/**
 * Prompt 模板类型
 */
export type PromptType = 'time_travel_analysis' | 'risk_scoring' | 'integrated_report';

/**
 * Prompt 模板
 */
export interface PromptTemplate {
  type: PromptType;
  systemPrompt: string;
  userPromptTemplate: string;
}

/**
 * LLM 分析器错误
 */
export class LLMProcessorError extends Error {
  constructor(message: string, public readonly code?: string) {
    super(message);
    this.name = 'LLMProcessorError';
  }
}

/**
 * LLM 分析器类
 * 支持多种 LLM API，提供 prompt 模板管理和结果解析
 */
export class LLMProcessor {
  private config: LLMConfig;
  private promptTemplates: Map<PromptType, PromptTemplate>;

  /**
   * 构造函数
   */
  constructor(config: LLMConfig) {
    this.config = this._validateConfig(config);
    this.promptTemplates = this._initPromptTemplates();
  }

  /**
   * 验证配置
   */
  private _validateConfig(config: LLMConfig): LLMConfig {
    const requiredApiKeyProviders = [
      LLMProvider.OPENAI,
      LLMProvider.ANTHROPIC,
      LLMProvider.ZHIPU,
      LLMProvider.BAIDU,
      LLMProvider.DASHSCOPE,
    ];

    if (requiredApiKeyProviders.includes(config.provider) && !config.apiKey) {
      throw new LLMProcessorError(
        `Provider ${config.provider} requires an API key`,
        'MISSING_API_KEY'
      );
    }

    return {
      ...config,
      temperature: config.temperature ?? 0.3,
      maxTokens: config.maxTokens ?? 2000,
      timeout: config.timeout ?? 60000,
      enableCache: config.enableCache ?? false,
    };
  }

  /**
   * 初始化 prompt 模板
   */
  private _initPromptTemplates(): Map<PromptType, PromptTemplate> {
    return new Map([
      [
        'time_travel_analysis',
        {
          type: 'time_travel_analysis',
          systemPrompt: `你是一位医保结算时间旅行分析专家。你的任务是分析患者的住院时间线、费用、诊断和手术记录，识别可能存在的医保违规行为。

请按以下步骤分析：
1. 首先梳理患者的时间线（入院 → 检查 → 治疗 → 出院 → 结算）
2. 识别时间逻辑异常（费用倒挂、诊断后置、时空跳跃等）
3. 识别诊断-治疗逻辑矛盾
4. 评估可能的造假模式

输出要求：
- 使用中文输出
- 分点列出可疑时间逻辑点
- 标注可能的造假模式
- 提供具体整改建议`,
          userPromptTemplate: this._createTimeTravelUserPrompt(),
        },
      ],
      [
        'risk_scoring',
        {
          type: 'risk_scoring',
          systemPrompt: `你是一位医保风险评估专家。请根据医学知识和医保结算规则，评估患者数据的风险等级。

评估维度：
1. 时间逻辑异常（住院时间线是否合理）
2. 诊断-治疗匹配度（诊断与手术是否匹配）
3. 费用模式异常（费用时间线是否合理）
4. 诊断严重度变化（入院与出院诊断严重度是否合理）

风险分级标准：
- 低风险（<40分）：数据基本合理，无明显异常
- 中风险（40-70分）：存在一些需要关注的异常点
- 高风险（>70分）：存在严重异常，需要重点审查`,
          userPromptTemplate: this._createRiskScoringUserPrompt(),
        },
      ],
      [
        'integrated_report',
        {
          type: 'integrated_report',
          systemPrompt: `你是一位医保数据分析专家。请综合患者的住院数据，生成一份可读的风险分析报告。

报告结构：
1. 患者概括（基本信息、住院时间、主要诊断）
2. 时间线分析（关键时间点梳理）
3. 发现的异常点（时间逻辑、诊断-治疗匹配、费用模式）
4. 可能的造假模式（基于医学知识和医保规则的判断）
5. 整改建议（具体、可操作）

输出要求：
- 使用中文输出
- 逻辑清晰，分点列出
- 建议具体可行`,
          userPromptTemplate: this._createIntegratedReportUserPrompt(),
        },
      ],
    ]);
  }

  /**
   * 初始化时间旅行分析的用户 prompt 模板
   * 基于"时间旅行"概念：将医保结算视为时间旅行，检测时间逻辑冲突
   */
  private _createTimeTravelUserPrompt(): string {
    return `# 任务说明
你是一位医保结算时间旅行分析专家。你的任务是将医保结算视为"时间旅行"，分析患者的住院时间轨迹，识别可能存在的医保违规行为。

# 输入数据
{{patientData}}

# 分析步骤
请按以下步骤进行分析：

## 步骤1：构建患者时间线
梳理患者从入院到结算的完整时间轨迹：
- 入院时间点和原因
- 住院期间的关键检查、诊断、治疗时间点
- 出院时间点和最终诊断
- 结算时间点和DRG/DIP分组

## 步骤2：检测时间逻辑冲突（时间旅行异常）
重点关注以下"时间旅行"类型的异常：

### 2.1 费用倒挂型（Cost Inversion）
- 出院后是否产生高额费用（如出院后1天内产生超过出院前日均费用5倍的费用）
- 费用时间线是否出现"回溯"（后发生的费用金额远高于前序）

### 2.2 诊断后置型（Diagnosis Postponement）
- 出院诊断是否包含罕见病或高权重DRG疾病，但入院时无相关记录
- 诊断严重度是否出现不合理"跃迁"（如从"感冒"直接变为"急性心梗"）

### 2.3 时空跳跃型（Time Spoofing）
- 时间戳是否乱序（如出院时间早于检查时间）
- 检查/治疗时间间隔是否为负值
- 结算时间早于入院时间

## 步骤3：识别可能的造假模式
基于医保反欺诈知识，识别以下典型造假模式：
- 费用夸大（Loginflation）：虚增费用项目或金额
- 诊断升级：将轻症诊断为重症以获取更高DRG权重
- 拆分住院：将一次住院拆分为多次以规避DRG限费
- 虚假住院：无实际住院但虚构医疗记录

## 步骤4：生成整改建议
针对发现的可疑点，提供具体、可操作的整改建议。

# 输出要求
- 使用中文输出
- 分点列出可疑时间逻辑点
- 标注可能的造假模式
- 提供具体整改建议

# 输出格式（JSON）
{
  "patientTimeline": {
    "admissionTime": "入院时间",
    "dischargeTime": "出院时间",
    "settlementTime": "结算时间",
    "keyEvents": [
      {
        "time": "事件时间",
        "type": "检查|诊断|治疗|手术|出院|结算",
        "description": "事件描述"
      }
    ]
  },
  "suspiciousPoints": [
    {
      "category": "TIME_ANOMALY" | "LOGIC_INCONSISTENCY" | "COST_ANOMALY" | "DIAGNOSIS_ANOMALY",
      "description": "具体描述",
      "severity": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
      "relatedFields": ["相关字段"],
      "evidence": ["证据1", "证据2"]
    }
  ],
  "illicitPatterns": [
    {
      "patternType": "cost_inversion" | "diagnosis_postponement" | "time_spoofing" | "loginflation",
      "patternName": "模式中文名称",
      "description": "模式描述",
      "evidence": ["证据1", "证据2"],
      "confidence": 0.85,
      "medicalKnowledgeBasis": "基于的医学/B款知识"
    }
  ],
  "suggestions": [
    "建议1：具体可操作的建议",
    "建议2：所需核查的资料",
    "建议3：建议联系的部门"
  ],
  "overallAssessment": {
    "isSuspicious": true,
    "riskLevel": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
    "confidence": 0.85,
    "analysisNotes": "分析备注"
  }
}`;
  }

  /**
   * 初始化风险评分的用户 prompt 模板
   * 基于医保结算时间旅行分析的风险评估
   */
  private _createRiskScoringUserPrompt(): string {
    return `# 任务说明
你是一位医保风险评估专家。请根据医学知识和医保结算规则，对"时间旅行者"（患者）的数据进行风险评估。

# 评分维度
请从以下维度进行评估：

## 1. 时间逻辑异常（时间旅行风险）
- 住院时间线是否合理（入院→检查→治疗→出院时间顺序）
- 时间戳是否出现"跳跃"或"倒流"
- 检查/治疗时间间隔是否异常

## 2. 诊断-治疗匹配度（临床逻辑风险）
- 主要诊断与主要手术是否匹配（如阑尾炎对应阑尾切除术）
- 手术科室与诊断科室是否一致
- 诊断严重度与治疗强度是否匹配

## 3. 费用模式异常（医保支付风险）
- 费用时间线是否合理（与住院时间匹配）
- 费用金额是否出现异常峰值
- 费用构成（检查、治疗、药品、材料）是否符合常规

## 4. 诊断严重度变化（DRG/DIP风险）
- 入院诊断与出院诊断严重度变化是否合理
- 出院诊断是否出现" случай性"高权重疾病
- DRG/DIP分组是否合理

# 风险分级标准
- 低风险（<40分）：数据基本合理，无明显异常
- 中风险（40-70分）：存在一些需要关注的异常点
- 高风险（>70分）：存在严重异常，需要重点审查
- 严重风险（>90分）：极有可能存在医保违规行为

# 输入数据
{{patientData}}

# 输出格式（JSON）
{
  "riskScore": 65,
  "riskLevel": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
  "breakdown": {
    "timeAnomalyScore": 70,
    "logicInconsistencyScore": 60,
    "costAnomalyScore": 65,
    "diagnosisSeverityScore": 75
  },
  "riskFactors": [
    {
      "factor": " Dimension",
      "impact": "POSITIVE" | "NEGATIVE",
      "score": 70,
      "description": "风险因素描述"
    }
  ],
  "assessment": "综合评估描述",
  "confidentialityScore": 0.85
}`;
  }

  /**
   * 初始化综合报告的用户 prompt 模板
   * 输出中文Markdown格式的完整风险分析报告
   */
  private _createIntegratedReportUserPrompt(): string {
    return `# 任务说明
你是一位医保数据分析专家。请综合患者的住院数据，生成一份可读性高的"时间旅行报告"，帮助医保办、质控科进行自检自查。

# 报告结构

## 报告标题
医保结算时间旅行分析报告 - [患者姓名/ID]

## 1. 患者概况
- 患者ID：脱敏后的患者标识
- 性别/年龄：基本人口学信息
- 入院方式：急诊/门诊转入/其它
- 入院科室 - 出院科室
- 住院天数：从入院到出院的总天数
- 入院方式：急诊/ urgent / 择期 / 妇产

## 2. 时间轨迹分析（时间旅行地图）
将患者的住院过程视为一次"时间旅行"，梳理关键时间点：

### 2.1 关键时间线
- 入院时间：原因和初步诊断
- 住院期间：主要检查、诊断、治疗的时间点
- 出院时间：最终诊断和出院情况
- 结算时间：DRG/DIP分组和结算信息

### 2.2 时间旅行"异常点"
- 日期跳跃：时间戳是否出现异常
- 逻辑倒挂：费用、诊断是否出现不合理"回溯"
- 时空扭曲：事件发生顺序是否合理

## 3. 时间逻辑审查
### 3.1 费用时间线
- 费用 vs 时间的分布图（文字描述）
- 是否存在出院后费用倒挂
- 费用峰值与医疗事件的关联

### 3.2 诊断演化路径
- 入院诊断 → 补充诊断 → 出院诊断
- 诊断严重度变化是否合理
- 是否出现"突然发现"的高权重疾病

### 3.3 手术与诊断匹配
- 主要诊断与主要手术的匹配度
- 手术科室与诊断科室的一致性
- 手术必要性评估

## 4. 可疑点清单
按严重度排序列出发现的可疑时间逻辑点：

### 高危可疑点
- [描述] - 证据链

### 中危可疑点
- [描述] - 证据链

### 低危可疑点
- [描述] - 证据链

## 5. 造假模式识别
基于医保反欺诈知识库，识别可能的造假模式：

| 模式类型 | 中文名称 | 证据强度 | 置信度 |
|---------|---------|---------|--------|
| cost_inversion | 费用倒挂型 | 低/中/高 | 0.85 |
| diagnosis_postponement | 诊断后置型 | 低/中/高 | 0.85 |
| time_spoofing | 时空跳跃型 | 低/中/高 | 0.85 |
| loginflation | 费用夸大型 | 低/中/高 | 0.85 |

## 6. 风险评分
| 维度 | 得分 | 说明 |
|------|------|------|
| 时间异常 | X/100 | 住院时间线合理性 |
| 逻辑矛盾 | X/100 | 诊断-治疗匹配度 |
| 费用模式 | X/100 | 费用时间线合理性 |
| 诊断严重度 | X/100 | 入院-出院诊断变化 |
| **综合风险** | **X/100** | 综合评分 |

风险等级：低风险（<40） / 中风险（40-70） / 高风险（>70） / 严重风险（>90）

## 7. 整改建议
针对发现的可疑点，提供具体、可操作的整改建议：

### 立即核查项（高风险）
- 建议1：具体核查内容
- 建议2：所需资料
- 建议3：核查部门

### 建议优化项（中低风险）
- 建议1：优化建议
- 建议2：改进措施

## 8. 附件
- 患者时间线明细表
- 费用明细表
- 诊断手术列表
- LLM分析置信度说明

# 输出要求
- 使用中文输出
- 采用Markdown格式
- 逻辑清晰，分点列出
- 建议具体可行
- 关键信息高亮显示

# 输入数据
{{patientData}}

# 输出格式
完整的Markdown文档，包含上述所有章节`;
  }

  /**
   * 构建 prompt
   */
  public buildPrompt(patient: PatientRecord, promptType: PromptType): LLMMessage[] {
    const template = this.promptTemplates.get(promptType);
    if (!template) {
      throw new LLMProcessorError(`Unknown prompt type: ${promptType}`, 'INVALID_PROMPT_TYPE');
    }

    const patientData = JSON.stringify(patient, null, 2);
    const userPrompt = template.userPromptTemplate.replace('{{patientData}}', patientData);

    return [
      { role: MessageRole.SYSTEM, content: template.systemPrompt },
      { role: MessageRole.USER, content: userPrompt },
    ];
  }

  /**
   * 调用 LLM API（模拟实现，实际使用时需要替换为真实 API 调用）
   */
  public async callAPI(messages: LLMMessage[]): Promise<LLMResponse> {
    // TODO: 实现真实的 API 调用逻辑
    // 这里先返回模拟响应
    return {
      success: true,
      content: JSON.stringify({
        suspiciousPoints: [] as SuspiciousPoint[],
        illicitPatterns: [] as IllicitPattern[],
        suggestions: [] as string[],
      }, null, 2),
      usage: {
        promptTokens: JSON.stringify(messages).length / 4,
        completionTokens: 100,
        totalTokens: JSON.stringify(messages).length / 4 + 100,
      },
    };
  }

  /**
   * 分析患者数据
   */
  public async analyzePatient(patient: PatientRecord): Promise<LLMAnalysisResult> {
    const messages = this.buildPrompt(patient, 'time_travel_analysis');

    const response = await this.callAPI(messages);
    if (!response.success) {
      throw new LLMProcessorError(response.error || 'LLM API call failed', 'API_CALL_FAILED');
    }

    return this._parseAnalysisResult(response.content || '', patient);
  }

  /**
   * 解析分析结果
   */
  private _parseAnalysisResult(content: string, patient: PatientRecord): LLMAnalysisResult {
    try {
      // 尝试解析 JSON 格式的结果
      let result;
      try {
        result = JSON.parse(content);
      } catch {
        // 如果不是 JSON，尝试提取关键信息
        result = this._parseFreeTextResult(content);
      }

      return {
        analysisId: `analysis_${Date.now()}`,
        patientId: patient.patientInfo.patientId,
        analysisTime: new Date().toISOString(),
        summary: result.summary || this._extractSummary(result),
        suspiciousPoints: result.suspiciousPoints || [],
        illicitPatterns: result.illicitPatterns || [],
        suggestions: result.suggestions || [],
        riskScore: result.riskScore || this._calculateRiskScore(result),
        riskLevel: this._determineRiskLevel(result),
        confidence: 0.85,
      };
    } catch (error) {
      throw new LLMProcessorError(`Failed to parse analysis result: ${error}`, 'PARSE_ERROR');
    }
  }

  /**
   * 解析自由文本结果
   */
  private _parseFreeTextResult(content: string): any {
    // 简单的文本提取逻辑
    const suspiciousPoints: SuspiciousPoint[] = [];
    const illicitPatterns: IllicitPattern[] = [];
    const suggestions: string[] = [];

    // 简单检测关键词
    if (content.includes('费用倒挂')) {
      suspiciousPoints.push({
        category: 'COST_ANOMALY' as const,
        description: '发现费用倒挂可疑点',
        severity: ('MEDIUM' as unknown) as import('../core/models').RiskLevel,
        relatedFields: ['chargeItems', 'totalCharges'],
      });
    }

    if (content.includes('诊断后置')) {
      suspiciousPoints.push({
        category: 'DIAGNOSIS_ANOMALY' as const,
        description: '发现诊断后置可疑点',
        severity: ('HIGH' as unknown) as import('../core/models').RiskLevel,
        relatedFields: ['admitDiag', 'dischargeDiag'],
      });
    }

    if (content.includes('时空跳跃')) {
      suspiciousPoints.push({
        category: 'TIME_ANOMALY' as const,
        description: '发现时空跳跃可疑点',
        severity: ('HIGH' as unknown) as import('../core/models').RiskLevel,
        relatedFields: ['admissionTime', 'dischargeTime'],
      });
    }

    return {
      suspiciousPoints,
      illicitPatterns,
      suggestions,
      summary: content.substring(0, 200) + (content.length > 200 ? '...' : ''),
    };
  }

  /**
   * 提取总结
   */
  private _extractSummary(result: any): string {
    const suspiciousCount = (result.suspiciousPoints || []).length;
    const patternCount = (result.illicitPatterns || []).length;

    if (suspiciousCount === 0 && patternCount === 0) {
      return '未发现明显异常';
    }

    return `发现 ${suspiciousCount} 个可疑点，${patternCount} 种可能的造假模式`;
  }

  /**
   * 计算风险评分
   */
  private _calculateRiskScore(result: any): number {
    const suspiciousPoints = result.suspiciousPoints || [];
    if (suspiciousPoints.length === 0) return 0;

    let score = 0;
    for (const point of suspiciousPoints) {
      switch (point.severity) {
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

    return Math.min(score, 100);
  }

  /**
   * 确定风险等级
   */
  private _determineRiskLevel(result: any): RiskLevel {
    const score = this._calculateRiskScore(result);
    if (score < 40) return RiskLevel.LOW;
    if (score < 70) return RiskLevel.MEDIUM;
    return RiskLevel.HIGH;
  }

  /**
   * 获取配置
   */
  public getConfig(): LLMConfig {
    return this.config;
  }

  /**
   * 生成患者时间线
   */
  public generatePatientTimeline(patient: PatientRecord): string {
    const lines: string[] = [];

    lines.push(`患者ID: ${patient.patientInfo.patientId}`);
    lines.push(`性别: ${patient.patientInfo.gender}, 年龄: ${patient.patientInfo.age} ${patient.patientInfo.ageUnit}`);
    lines.push(`入院时间: ${patient.admissionTime}`);
    lines.push(`出院时间: ${patient.dischargeTime}`);
    lines.push(`住院天数: ${patient.hospitalStayDays}`);
    lines.push(`主诊科室: ${patient.mainDept}`);

    // 诊断时间线
    const diags = [
      patient.admitDiag,
      ...patient.inHospitalDiags,
      patient.dischargeDiag,
    ].filter(Boolean) as Diagnosis[];
    if (diags.length > 0) {
      lines.push('\n【诊断时间线】');
      diags.forEach(diag => {
        lines.push(`- ${diag.time} ${diag.type}: ${diag.name} (${diag.code})`);
      });
    }

    // 手术时间线
    if (patient.procedures.length > 0) {
      lines.push('\n【手术时间线】');
      patient.procedures.forEach(proc => {
        lines.push(`- ${proc.time} ${proc.name} (${proc.code}) - ${proc.dept}`);
      });
    }

    // 费用时间线
    if (patient.chargeItems.length > 0) {
      lines.push('\n【费用时间线】');
      patient.chargeItems.forEach(charge => {
        lines.push(`- ${charge.chargeTime} ${charge.itemName} - ¥${charge.totalCost}`);
      });
      lines.push(`\n总费用: ¥${patient.totalCharges}`);
    }

    return lines.join('\n');
  }
}
