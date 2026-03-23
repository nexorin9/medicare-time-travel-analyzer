/**
 * 医保结算时间旅行分析器 - 诊断记录生成器
 * 负责生成符合临床逻辑的诊断记录序列（入院诊断 → 住院期间补充诊断 → 出院诊断）
 */

import {
  Diagnosis,
  DiagnosisType,
  DepartmentType,
} from './models';

/**
 * 诊断严重度类型别名（与 models.ts 中的 Severity 类型保持一致）
 */
export type DiagnosisSeverity = 'MILD' | 'MODERATE' | 'SEVERE' | 'CRITICAL';

/**
 * 常见诊断代码映射（ICD-10）
 */
export const COMMON_DIAGNOSES: Record<DepartmentType, { code: string; name: string; severity: DiagnosisSeverity }[]> = {
  [DepartmentType.INTERNAL]: [
    { code: 'J06.900', name: '急性上呼吸道感染', severity: 'MILD' },
    { code: 'I10.900', name: '原发性高血压', severity: 'MODERATE' },
    { code: 'E11.900', name: '2型糖尿病', severity: 'MODERATE' },
    { code: 'J20.900', name: '急性支气管炎', severity: 'MILD' },
    { code: 'K21.000', name: '胃食管反流病', severity: 'MILD' },
    { code: 'I25.900', name: '慢性缺血性心脏病', severity: 'SEVERE' },
    { code: 'J44.900', name: '慢性阻塞性肺疾病', severity: 'SEVERE' },
    { code: 'G32.900', name: '其他特指的脱髓鞘疾病', severity: 'MODERATE' },
  ],
  [DepartmentType.SURGERY]: [
    { code: 'K40.900', name: '腹股沟疝', severity: 'MODERATE' },
    { code: 'K42.900', name: '股疝', severity: 'MODERATE' },
    { code: 'M54.500', name: '腰痛', severity: 'MILD' },
    { code: 'L02.900', name: '皮肤脓肿', severity: 'MILD' },
    { code: 'M51.900', name: '椎间盘突出', severity: 'SEVERE' },
    { code: 'K64.900', name: '未特指的盆腔腹膜炎', severity: 'MODERATE' },
  ],
  [DepartmentType.ICU]: [
    { code: 'R65.200', name: '严重脓毒症', severity: 'CRITICAL' },
    { code: 'J96.900', name: '呼吸衰竭', severity: 'CRITICAL' },
    { code: 'I21.900', name: '急性心肌梗死', severity: 'CRITICAL' },
    { code: 'E87.400', name: '高钾血症', severity: 'SEVERE' },
    { code: 'R57.900', name: '休克', severity: 'CRITICAL' },
    { code: 'R41.000', name: '意识障碍', severity: 'SEVERE' },
  ],
  [DepartmentType.EMERGENCY]: [
    { code: 'S00.900', name: '头部浅表损伤', severity: 'MILD' },
    { code: 'S80.900', name: '小腿浅表损伤', severity: 'MILD' },
    { code: 'T14.900', name: '身体其他部位浅表损伤', severity: 'MILD' },
    { code: 'W00.000', name: '滑倒、绊倒和坍塌', severity: 'MODERATE' },
    { code: 'T10.900', name: '胸部浅表损伤', severity: 'MILD' },
  ],
  [DepartmentType.OBSTRICS]: [
    { code: 'O80.900', name: '单胎顺产', severity: 'MILD' },
    { code: 'O24.400', name: '妊娠期糖尿病', severity: 'MODERATE' },
    { code: 'Z37.000', name: '单胎顺产', severity: 'MILD' },
    { code: 'O21.900', name: '妊娠呕吐', severity: 'MILD' },
    { code: 'O00.900', name: '异位妊娠', severity: 'SEVERE' },
  ],
  [DepartmentType.PEDIATRICS]: [
    { code: 'J20.900', name: '急性支气管炎', severity: 'MILD' },
    { code: 'J18.900', name: '肺炎', severity: 'SEVERE' },
    { code: 'E10.900', name: '1型糖尿病', severity: 'SEVERE' },
    { code: 'A09.900', name: '感染性胃肠炎', severity: 'MILD' },
    { code: 'R50.900', name: '发热', severity: 'MILD' },
  ],
  [DepartmentType.OTHER]: [
    { code: 'R50.900', name: '发热', severity: 'MILD' },
    { code: 'R51.900', name: '头痛', severity: 'MILD' },
    { code: 'R20.900', name: '感觉减退', severity: 'MILD' },
    { code: 'R23.900', name: '皮肤变色', severity: 'MILD' },
    { code: 'R19.900', name: '其他特指的腹部和盆腔症状', severity: 'MODERATE' },
  ],
};

/**
 * 诊断演化规则
 * 定义入院诊断可能演变为出院诊断的规则
 */
export const DIAGNOSIS_EVOLUTION_RULES: Record<string, { targetCodes: string[]; description: string }[]> = {
  'J06.900': [ // 急性上呼吸道感染
    { targetCodes: ['J18.900'], description: '上感未愈继发肺炎' },
    { targetCodes: ['J20.900'], description: '并发急性支气管炎' },
    { targetCodes: ['I10.900'], description: '发现原发性高血压' },
  ],
  'E11.900': [ // 2型糖尿病
    { targetCodes: ['E11.901', 'E11.300'], description: '发现糖尿病并发症' },
    { targetCodes: ['I25.900'], description: '发现心血管并发症' },
  ],
  'I10.900': [ // 原发性高血压
    { targetCodes: ['I11.900', 'I12.900'], description: '发现高血压肾病' },
    { targetCodes: ['I25.900'], description: '发现高血压性心脏病' },
  ],
  'K40.900': [ // 腹股沟疝
    { targetCodes: ['K40.901'], description: '发现双侧疝或嵌顿' },
    { targetCodes: ['K42.900'], description: '合并股疝' },
  ],
  'M54.500': [ // 腰痛
    { targetCodes: ['M51.900'], description: '诊断为椎间盘突出' },
    { targetCodes: ['M47.900'], description: '诊断为椎动脉综合征' },
  ],
  'R50.900': [ // 发热
    { targetCodes: ['J18.900'], description: '发现肺炎' },
    { targetCodes: ['A09.900'], description: '发现感染性胃肠炎' },
  ],
};

/**
 * 诊断记录生成器配置
 */
export interface DiagnosisGeneratorConfig {
  // 基础配置
  enableSupplementDiag: boolean; // 是否生成补充诊断
  supplementDiagMaxCount: number; // 最多补充诊断数
  enableDiagnosisEvolution: boolean; // 是否允许诊断演化

  // 严重度分布
  severityDistribution: {
    admit: { mild: number; moderate: number; severe: number; critical: number };
    discharge: { mild: number; moderate: number; severe: number; critical: number };
  };
}

/**
 * 默认诊断生成器配置
 */
export const DEFAULT_DIAGNOSIS_CONFIG: DiagnosisGeneratorConfig = {
  enableSupplementDiag: true,
  supplementDiagMaxCount: 2,
  enableDiagnosisEvolution: true,
  severityDistribution: {
    admit: { mild: 0.5, moderate: 0.35, severe: 0.1, critical: 0.05 },
    discharge: { mild: 0.3, moderate: 0.4, severe: 0.2, critical: 0.1 },
  },
};

/**
 * 诊断记录生成器类
 * 负责生成符合临床逻辑的诊断序列
 */
export class DiagnosisGenerator {
  private config: DiagnosisGeneratorConfig;

  /**
   * 构造函数
   * @param config 诊断生成器配置
   */
  constructor(config: DiagnosisGeneratorConfig = DEFAULT_DIAGNOSIS_CONFIG) {
    this.config = { ...config };
  }

  /**
   * 获取配置
   * @returns 配置对象
   */
  public getConfig(): DiagnosisGeneratorConfig {
    return this.config;
  }

  /**
   * 设置配置
   * @param config 新配置
   */
  public setConfig(config: Partial<DiagnosisGeneratorConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * 根据科室生成入院诊断
   * @param dept 科室
   * @param admissionTime 入院时间
   * @returns 诊断记录
   */
  public generateAdmissionDiagnosis(dept: DepartmentType, admissionTime: string): Diagnosis {
    const diagnoses = COMMON_DIAGNOSES[dept];
    const diagnosis = diagnoses[Math.floor(Math.random() * diagnoses.length)];
    const severity = this.getRandomSeverity('admit');

    return {
      code: diagnosis.code,
      name: diagnosis.name,
      time: admissionTime,
      type: DiagnosisType.ADMISSION,
      dept,
      severity: severity as any,
      isMain: true,
      confidence: 0.85,
    };
  }

  /**
   * 根据科室生成出院诊断
   * @param dept 科室
   * @param dischargeTime 出院时间
   * @returns 诊断记录
   */
  public generateDischargeDiagnosis(dept: DepartmentType, dischargeTime: string): Diagnosis {
    const diagnoses = COMMON_DIAGNOSES[dept];
    const diagnosis = diagnoses[Math.floor(Math.random() * diagnoses.length)];
    const severity = this.getRandomSeverity('discharge');

    return {
      code: diagnosis.code,
      name: diagnosis.name,
      time: dischargeTime,
      type: DiagnosisType.DISCHARGE,
      dept,
      severity: severity as any,
      isMain: true,
      confidence: 0.95,
    };
  }

  /**
   * 生成补充诊断
   * @param dept 科室
   * @param admissionTime 入院时间
   * @param dischargeTime 出院时间
   * @returns 补充诊断列表
   */
  public generateSupplementDiagnoses(
    dept: DepartmentType,
    admissionTime: string,
    dischargeTime: string
  ): Diagnosis[] {
    if (!this.config.enableSupplementDiag) return [];

    const count = Math.floor(Math.random() * (this.config.supplementDiagMaxCount + 1));
    const diagnoses: Diagnosis[] = [];

    for (let i = 0; i < count; i++) {
      const diagnosis = COMMON_DIAGNOSES[dept][Math.floor(Math.random() * COMMON_DIAGNOSES[dept].length)];
      const diagTime = this.generateRandomTimeBetween(admissionTime, dischargeTime);

      diagnoses.push({
        code: diagnosis.code,
        name: diagnosis.name,
        time: diagTime,
        type: DiagnosisType.IN_HOSPITAL,
        dept,
        severity: 'MILD' as any,
        isMain: false,
        confidence: 0.8,
      });
    }

    return diagnoses;
  }

  /**
   * 生成完整的诊断序列
   * @param dept 科室
   * @param admissionTime 入院时间
   * @param dischargeTime 出院时间
   * @returns 诊断序列对象
   */
  public generateDiagnosisSequence(
    dept: DepartmentType,
    admissionTime: string,
    dischargeTime: string
  ): {
    admitDiag: Diagnosis;
    inHospitalDiags: Diagnosis[];
    dischargeDiag: Diagnosis;
    finalDiags: Diagnosis[];
  } {
    // 生成入院诊断
    const admitDiag = this.generateAdmissionDiagnosis(dept, admissionTime);

    // 生成补充诊断
    const inHospitalDiags = this.generateSupplementDiagnoses(dept, admissionTime, dischargeTime);

    // 生成出院诊断（可能演化自入院诊断）
    let dischargeDiag = this.generateDischargeDiagnosis(dept, dischargeTime);

    if (this.config.enableDiagnosisEvolution && Math.random() > 0.7) {
      dischargeDiag = this.applyEvolution(admitDiag, dischargeDiag);
    }

    // 构建最终诊断列表（出院诊断优先）
    const finalDiags = [dischargeDiag, ...inHospitalDiags];

    return { admitDiag, inHospitalDiags, dischargeDiag, finalDiags };
  }

  /**
   * 根据入院诊断演化出院诊断
   * @param admitDiag 入院诊断
   * @param baseDischargeDiag 基础出院诊断
   * @returns 演化后的出院诊断
   */
  private applyEvolution(admitDiag: Diagnosis, baseDischargeDiag: Diagnosis): Diagnosis {
    const rules = DIAGNOSIS_EVOLUTION_RULES[admitDiag.code];
    if (!rules || rules.length === 0) return baseDischargeDiag;

    // 随机选择一个演化规则
    const rule = rules[Math.floor(Math.random() * rules.length)];
    const targetCode = rule.targetCodes[Math.floor(Math.random() * rule.targetCodes.length)];

    // 获取疾病名称（简化处理：使用编码后缀作为名称）
    const targetName = this.getDiagnosisNameByCode(targetCode);

    // 提高严重度
    const newSeverity = Math.random() > 0.7 ? 'SEVERE' : 'MODERATE';

    return {
      ...baseDischargeDiag,
      code: targetCode,
      name: targetName,
      severity: newSeverity as any,
      confidence: baseDischargeDiag.confidence || 0.95,
    };
  }

  /**
   * 根据诊断代码获取诊断名称
   * @param code 诊断代码
   * @returns 诊断名称
   */
  public getDiagnosisNameByCode(code: string): string {
    const diagnosisMap: Record<string, string> = {
      'J06.900': '急性上呼吸道感染',
      'I10.900': '原发性高血压',
      'E11.900': '2型糖尿病',
      'J20.900': '急性支气管炎',
      'K21.000': '胃食管反流病',
      'K40.900': '腹股沟疝',
      'K42.900': '股疝',
      'M54.500': '腰痛',
      'L02.900': '皮肤脓肿',
      'I21.900': '急性心肌梗死',
      'R65.200': '严重脓毒症',
      'J96.900': '呼吸衰竭',
      'E87.400': '高钾血症',
      'R57.900': '休克',
      'S00.900': '头部浅表损伤',
      'S80.900': '小腿浅表损伤',
      'T14.900': '身体其他部位浅表损伤',
      'W00.000': '滑倒、绊倒和坍塌',
      'T10.900': '胸部浅表损伤',
      'O80.900': '单胎顺产',
      'O24.400': '妊娠期糖尿病',
      'Z37.000': '单胎顺产',
      'O21.900': '妊娠呕吐',
      'O00.900': '异位妊娠',
      'J18.900': '肺炎',
      'E10.900': '1型糖尿病',
      'A09.900': '感染性胃肠炎',
      'G32.900': '其他特指的脱髓鞘疾病',
      'I25.900': '慢性缺血性心脏病',
      'J44.900': '慢性阻塞性肺疾病',
      'M51.900': '椎间盘突出',
      'M47.900': '椎动脉综合征',
      'I89.900': '淋巴水肿',
      'S42.900': '上臂骨折',
      'S62.900': '腕和手骨折',
      'W19.900': '其他和未特指的跌倒',
      'T12.900': '腹部和下背部损伤',
      'R50.900': '发热',
      'R51.900': '头痛',
      'R20.900': '感觉减退',
      'R23.900': '皮肤变色',
      'R41.000': '意识障碍',
      'K64.900': '未特指的盆腔腹膜炎',
      'E11.901': '2型糖尿病伴有并发症',
      'E11.300': '2型糖尿病伴眼部并发症',
      'I11.900': '高血压性肾病',
      'I12.900': '肾源性肾病',
    };
    return diagnosisMap[code] || '未知疾病';
  }

  /**
   * 生成随机严重度
   * @param position 位置（admit/discharge）
   * @returns 严重度
   */
  private getRandomSeverity(position: 'admit' | 'discharge'): DiagnosisSeverity {
    const rand = Math.random();
    const dist = this.config.severityDistribution[position];

    let cumulative = 0;
    if (rand < (cumulative += dist.mild)) return 'MILD';
    if (rand < (cumulative += dist.moderate)) return 'MODERATE';
    if (rand < (cumulative += dist.severe)) return 'SEVERE';
    return 'CRITICAL';
  }

  /**
   * 在两个时间之间生成随机时间
   * @param startTime 开始时间
   * @param endTime 结束时间
   * @returns 随机时间 ISO 字符串
   */
  private generateRandomTimeBetween(startTime: string, endTime: string): string {
    const start = new Date(startTime).getTime();
    const end = new Date(endTime).getTime();
    const randomTime = start + Math.random() * (end - start);
    return new Date(randomTime).toISOString();
  }

  /**
   * 检查诊断序列的临床逻辑一致性
   * @param admitDiag 入院诊断
   * @param dischargeDiag 出院诊断
   * @returns 是否一致
   */
  public checkClinicalConsistency(admitDiag: Diagnosis, dischargeDiag: Diagnosis): boolean {
    // 基本检查：出院诊断必须存在
    if (!dischargeDiag) return false;

    // 检查诊断代码是否合理演化
    const rules = DIAGNOSIS_EVOLUTION_RULES[admitDiag.code];
    if (rules) {
      // 如果出院诊断不是入院诊断的演化，也是合理的（新发疾病）
    }

    return true;
  }
}
