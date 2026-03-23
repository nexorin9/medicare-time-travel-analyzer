/**
 * 医保结算时间旅行分析器 - 手术记录生成器
 * 负责生成符合临床逻辑的手术/操作记录，支持与诊断的匹配规则
 */

import {
  Procedure,
  ProcedureCategory,
  DepartmentType,
  Diagnosis,
} from './models';

/**
 * 麻醉方式类型别名（与 models.ts 保持一致）
 */
export type AnesthesiaType = 'LOCAL' | 'SPINAL' | 'GENERAL' | '其他';

/**
 * 手术结果类型别名（与 models.ts 保持一致）
 */
export type SurgicalOutcome = 'SUCCESS' | 'COMPLICATION' | 'DEATH';

/**
 * 手术类别定义
 */
export const SURGERY_CATEGORIES = {
  [DepartmentType.INTERNAL]: [
    { code: '00.0000', name: '全身麻醉', duration: [30, 60] },
    { code: '38.9000', name: '其他神经系统诊断性操作', duration: [15, 30] },
    { code: '39.9000', name: '心血管系统其他诊断性操作', duration: [30, 60] },
  ],
  [DepartmentType.SURGERY]: [
    { code: '00.1000', name: '硬膜外麻醉', duration: [30, 45] },
    { code: '47.0000', name: '阑尾切除术', duration: [60, 120] },
    { code: '54.5000', name: '腹股沟疝修补术', duration: [60, 90] },
    { code: '64.0000', name: '皮肤移植术', duration: [90, 180] },
    { code: '66.0000', name: '关节镜检查', duration: [60, 120] },
    { code: '01.0000', name: '头面部浅表组织清创', duration: [30, 60] },
  ],
  [DepartmentType.ICU]: [
    { code: '00.0000', name: '全身麻醉', duration: [30, 120] },
    { code: '39.9000', name: '心血管系统其他诊断性操作', duration: [60, 120] },
    { code: '96.0000', name: '其他物理治疗', duration: [30, 60] },
    { code: '38.9000', name: '其他神经系统诊断性操作', duration: [30, 60] },
  ],
  [DepartmentType.EMERGENCY]: [
    { code: '00.0000', name: '全身麻醉', duration: [30, 60] },
    { code: '86.0000', name: '清创术', duration: [60, 120] },
    { code: '87.0000', name: '缝合术', duration: [30, 60] },
    { code: '01.0000', name: '头面部浅表组织清创', duration: [45, 90] },
  ],
  [DepartmentType.OBSTRICS]: [
    { code: '00.0000', name: '全身麻醉', duration: [30, 60] },
    { code: '72.0000', name: '阴道分娩', duration: [60, 180] },
    { code: '73.0000', name: '剖宫产', duration: [90, 180] },
    { code: '74.0000', name: '人工破膜', duration: [15, 30] },
  ],
  [DepartmentType.PEDIATRICS]: [
    { code: '00.0000', name: '全身麻醉', duration: [30, 60] },
    { code: '12.0000', name: '扁桃体切除术', duration: [60, 90] },
    { code: '13.0000', name: '腺样体切除术', duration: [60, 90] },
    { code: '00.1000', name: '硬膜外麻醉', duration: [30, 45] },
  ],
  [DepartmentType.OTHER]: [
    { code: '00.0000', name: '全身麻醉', duration: [30, 60] },
    { code: '01.0000', name: '头面部浅表组织清创', duration: [30, 60] },
    { code: '02.0000', name: '其他体表清创', duration: [30, 60] },
  ],
};

/**
 * 诊断-手术匹配知识库
 * 定义主要诊断对应的常见手术
 */
export const DIAGNOSIS_SURGERY_MATCH: Record<string, { code: string; name: string; dept: DepartmentType; duration: [number, number] }[]> = {
  'K40.900': [ // 腹股沟疝
    { code: '54.5000', name: '腹股沟疝修补术', dept: DepartmentType.SURGERY, duration: [60, 90] },
    { code: '47.0000', name: '阑尾切除术', dept: DepartmentType.SURGERY, duration: [60, 120] },
  ],
  'K42.900': [ // 股疝
    { code: '54.5000', name: '腹股沟疝修补术', dept: DepartmentType.SURGERY, duration: [60, 90] },
    { code: '86.0000', name: '清创术', dept: DepartmentType.SURGERY, duration: [60, 120] },
  ],
  'M54.500': [ // 腰痛
    { code: '66.0000', name: '关节镜检查', dept: DepartmentType.SURGERY, duration: [60, 120] },
  ],
  'M51.900': [ // 椎间盘突出
    { code: '66.0000', name: '关节镜检查', dept: DepartmentType.SURGERY, duration: [60, 120] },
    { code: '00.1000', name: '硬膜外麻醉', dept: DepartmentType.SURGERY, duration: [30, 45] },
  ],
  'J18.900': [ // 肺炎
    { code: '87.0000', name: '缝合术', dept: DepartmentType.EMERGENCY, duration: [30, 60] },
  ],
  'L02.900': [ // 皮肤脓肿
    { code: '01.0000', name: '头面部浅表组织清创', dept: DepartmentType.SURGERY, duration: [30, 60] },
    { code: '86.0000', name: '清创术', dept: DepartmentType.SURGERY, duration: [60, 120] },
  ],
  'S00.900': [ // 头部浅表损伤
    { code: '86.0000', name: '清创术', dept: DepartmentType.EMERGENCY, duration: [60, 120] },
    { code: '87.0000', name: '缝合术', dept: DepartmentType.EMERGENCY, duration: [30, 60] },
  ],
  'K21.000': [ // 胃食管反流病
    { code: '00.0000', name: '全身麻醉', dept: DepartmentType.INTERNAL, duration: [30, 60] },
  ],
  'O80.900': [ // 单胎顺产
    { code: '72.0000', name: '阴道分娩', dept: DepartmentType.OBSTRICS, duration: [60, 180] },
  ],
  'O24.400': [ // 妊娠期糖尿病
    { code: '00.0000', name: '全身麻醉', dept: DepartmentType.OBSTRICS, duration: [30, 60] },
  ],
  'O00.900': [ // 异位妊娠
    { code: '73.0000', name: '剖宫产', dept: DepartmentType.OBSTRICS, duration: [90, 180] },
    { code: '00.1000', name: '硬膜外麻醉', dept: DepartmentType.OBSTRICS, duration: [30, 45] },
  ],
  'I21.900': [ // 急性心肌梗死
    { code: '39.9000', name: '心血管系统其他诊断性操作', dept: DepartmentType.INTERNAL, duration: [60, 120] },
  ],
  'M47.900': [ // 椎动脉综合征
    { code: '66.0000', name: '关节镜检查', dept: DepartmentType.SURGERY, duration: [60, 120] },
  ],
};

/**
 * 手术记录生成器配置
 */
export interface ProcedureGeneratorConfig {
  // 基础配置
  surgeryRate: number; // 有手术的概率 (0-1)
  enableEmergencySurgery: boolean; // 是否允许急诊手术
  enableMultiSurgery: boolean; // 是否允许多次手术

  // 手术时长范围（分钟）
  minDuration: number;
  maxDuration: number;

  // 麻醉方式分布
  anesthesiaDistribution: {
    local: number;
    spinal: number;
    general: number;
    epidural: number;
  };

  // 手术结果分布
  outcomeDistribution: {
    success: number;
    complication: number;
    death: number;
  };
}

/**
 * 默认手术生成器配置
 */
export const DEFAULT_PROCEDURE_CONFIG: ProcedureGeneratorConfig = {
  surgeryRate: 0.4, // 40% 机会有手术
  enableEmergencySurgery: true,
  enableMultiSurgery: false,
  minDuration: 15,
  maxDuration: 300,
  anesthesiaDistribution: {
    local: 0.15,
    spinal: 0.25,
    general: 0.55,
    epidural: 0.05,
  },
  outcomeDistribution: {
    success: 0.92,
    complication: 0.06,
    death: 0.02,
  },
};

/**
 * 手术记录生成器类
 * 负责生成符合临床逻辑的手术记录
 */
export class ProcedureGenerator {
  private config: ProcedureGeneratorConfig;

  /**
   * 构造函数
   * @param config 手术生成器配置
   */
  constructor(config: ProcedureGeneratorConfig = DEFAULT_PROCEDURE_CONFIG) {
    this.config = { ...config };
  }

  /**
   * 获取配置
   * @returns 配置对象
   */
  public getConfig(): ProcedureGeneratorConfig {
    return this.config;
  }

  /**
   * 设置配置
   * @param config 新配置
   */
  public setConfig(config: Partial<ProcedureGeneratorConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * 根据科室和诊断生成手术记录
   * @param dept 科室
   * @param diagnoses 诊断列表
   * @param admissionTime 入院时间
   * @param dischargeTime 出院时间
   * @returns 手术记录（可选）
   */
  public generateProcedure(
    dept: DepartmentType,
    diagnoses: Diagnosis[],
    admissionTime: string,
    dischargeTime: string
  ): Procedure | undefined {
    // 根据配置决定是否生成手术
    if (Math.random() > this.config.surgeryRate) {
      return undefined;
    }

    // 确定手术时间（住院期间）
    const surgeryTime = this.generateRandomTimeBetween(admissionTime, dischargeTime);

    // 根据诊断选择手术
    let surgeryInfo = this.selectSurgeryByDiagnosis(diagnoses, dept);

    // 如果没有找到匹配的手术，使用科室默认手术
    if (!surgeryInfo) {
      surgeryInfo = this.selectRandomSurgery(dept);
    }

    // 生成手术记录
    const procedure: Procedure = {
      code: surgeryInfo.code,
      name: surgeryInfo.name,
      time: surgeryTime,
      category: ProcedureCategory.SURGICAL,
      dept: surgeryInfo.dept || dept,
      surgeon: `DR_${Math.floor(Math.random() * 1000)}`,
      duration: this.getRandomDuration(surgeryInfo),
      anesthesiaType: this.getRandomAnesthesia() || 'GENERAL',
      isEmergency: this.config.enableEmergencySurgery && Math.random() > 0.85,
      outcome: this.getRandomOutcome() || 'SUCCESS',
      confidence: 0.92,
    };

    return procedure;
  }

  /**
   * 生成完整的手术记录列表
   * @param dept 科室
   * @param diagnoses 诊断列表
   * @param admissionTime 入院时间
   * @param dischargeTime 出院时间
   * @returns 手术记录列表
   */
  public generateProcedures(
    dept: DepartmentType,
    diagnoses: Diagnosis[],
    admissionTime: string,
    dischargeTime: string
  ): {
    procedures: Procedure[];
    mainProcedure: Procedure | undefined;
  } {
    const procedures: Procedure[] = [];
    let mainProcedure: Procedure | undefined;

    // 生成主手术
    const firstSurgery = this.generateProcedure(dept, diagnoses, admissionTime, dischargeTime);
    if (firstSurgery) {
      procedures.push(firstSurgery);
      mainProcedure = firstSurgery;
    }

    // 如果允许多次手术，生成额外手术
    if (this.config.enableMultiSurgery && Math.random() > 0.7) {
      const secondSurgery = this.generateProcedure(dept, diagnoses, admissionTime, dischargeTime);
      if (secondSurgery) {
        procedures.push(secondSurgery);
      }
    }

    return { procedures, mainProcedure };
  }

  /**
   * 根据诊断选择手术
   * @param diagnoses 诊断列表
   * @param dept 科室
   * @returns 手术信息
   */
  private selectSurgeryByDiagnosis(diagnoses: Diagnosis[], dept: DepartmentType): {
    code: string;
    name: string;
    dept: DepartmentType;
    duration: [number, number];
  } | undefined {
    // 查找主要诊断
    const mainDiagnosis = diagnoses.find(d => d.isMain) || diagnoses[0];
    if (!mainDiagnosis) return undefined;

    // 查找诊断-手术匹配
    const matches = DIAGNOSIS_SURGERY_MATCH[mainDiagnosis.code];
    if (matches) {
      // 优先选择同科室的手术
      const sameDeptMatches = matches.filter(m => m.dept === dept);
      if (sameDeptMatches.length > 0) {
        return sameDeptMatches[Math.floor(Math.random() * sameDeptMatches.length)];
      }
      return matches[Math.floor(Math.random() * matches.length)];
    }

    return undefined;
  }

  /**
   * 随机选择手术（当没有诊断匹配时）
   * @param dept 科室
   * @returns 手术信息
   */
  private selectRandomSurgery(dept: DepartmentType): {
    code: string;
    name: string;
    dept: DepartmentType;
    duration: [number, number];
  } {
    const surgeries = SURGERY_CATEGORIES[dept];
    const surgery = surgeries[Math.floor(Math.random() * surgeries.length)];
    const duration: [number, number] = [surgery.duration[0], surgery.duration[surgery.duration.length - 1]];
    return {
      code: surgery.code,
      name: surgery.name,
      dept,
      duration,
    };
  }

  /**
   * 根据手术代码获取手术名称
   * @param code 手术代码
   * @returns 手术名称
   */
  public getSurgeryNameByCode(code: string): string {
    const surgeryMap: Record<string, string> = {
      '00.0000': '全身麻醉',
      '38.9000': '其他神经系统诊断性操作',
      '39.9000': '心血管系统其他诊断性操作',
      '00.1000': '硬膜外麻醉',
      '47.0000': '阑尾切除术',
      '54.5000': '腹股沟疝修补术',
      '64.0000': '皮肤移植术',
      '66.0000': '关节镜检查',
      '72.0000': '阴道分娩',
      '73.0000': '剖宫产',
      '74.0000': '人工破膜',
      '86.0000': '清创术',
      '87.0000': '缝合术',
      '12.0000': '扁桃体切除术',
      '13.0000': '腺样体切除术',
      '01.0000': '头面部浅表组织清创',
      '02.0000': '其他体表清创',
      '96.0000': '其他物理治疗',
    };
    return surgeryMap[code] || '未知手术';
  }

  /**
   * 生成随机手术时间
   * @param admissionTime 入院时间
   * @param dischargeTime 出院时间
   * @returns 手术时间 ISO 字符串
   */
  public generateRandomSurgeryTime(
    admissionTime: string,
    dischargeTime: string
  ): string {
    return this.generateRandomTimeBetween(admissionTime, dischargeTime);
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
   * 获取随机手术时长
   * @param surgery 手术信息
   * @returns 手术时长（分钟）
   */
  private getRandomDuration(surgery: { duration: [number, number] }): number {
    const [min, max] = surgery.duration;
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  /**
   * 获取随机麻醉方式
   * @returns 麻醉方式
   */
  private getRandomAnesthesia(): AnesthesiaType | undefined {
    const rand = Math.random();
    const dist = this.config.anesthesiaDistribution;

    let cumulative = 0;
    if (rand < (cumulative += dist.local)) return 'LOCAL';
    if (rand < (cumulative += dist.spinal)) return 'SPINAL';
    if (rand < (cumulative += dist.general)) return 'GENERAL';
    if (rand < (cumulative += dist.epidural)) return '其他';
    return undefined;
  }

  /**
   * 获取随机手术结果
   * @returns 手术结果
   */
  private getRandomOutcome(): SurgicalOutcome | undefined {
    const rand = Math.random();
    const dist = this.config.outcomeDistribution;

    let cumulative = 0;
    if (rand < (cumulative += dist.success)) return 'SUCCESS';
    if (rand < (cumulative += dist.complication)) return 'COMPLICATION';
    if (rand < (cumulative += dist.death)) return 'DEATH';
    return undefined;
  }

  /**
   * 检查诊断-手术匹配度
   * @param diagnosis 诊断
   * @param procedure 手术
   * @returns 匹配度分数 (0-1)
   */
  public checkMatchScore(
    diagnosis: Diagnosis,
    procedure: Procedure
  ): number {
    const matches = DIAGNOSIS_SURGERY_MATCH[diagnosis.code];
    if (!matches) return 0.3; // 默认低分

    const matched = matches.find(m => m.code === procedure.code);
    if (matched) return 1.0;

    // 同科室手术得中等分数
    if (procedure.dept === this.getDeptByDiagnosis(diagnosis.code)) {
      return 0.7;
    }

    return 0.5;
  }

  /**
   * 根据诊断代码获取科室
   * @param code 诊断代码
   * @returns 科室
   */
  private getDeptByDiagnosis(code: string): DepartmentType {
    if (code.startsWith('J') || code.startsWith('I') || code.startsWith('E')) {
      return DepartmentType.INTERNAL;
    }
    if (code.startsWith('K') || code.startsWith('M') || code.startsWith('L') || code.startsWith('S') || code.startsWith('T')) {
      return DepartmentType.SURGERY;
    }
    if (code.startsWith('O')) {
      return DepartmentType.OBSTRICS;
    }
    if (code.startsWith('Z')) {
      return DepartmentType.OBSTRICS;
    }
    return DepartmentType.OTHER;
  }

  /**
   * 检查手术记录的临床逻辑一致性
   * @param procedure 手术记录
   * @param diagnoses 诊断列表
   * @returns 是否一致
   */
  public checkClinicalConsistency(procedure: Procedure, diagnoses: Diagnosis[]): boolean {
    // 基本检查：手术必须有诊断支持
    if (diagnoses.length === 0) return false;

    // 检查是否有匹配的诊断
    const hasMatch = diagnoses.some(d => {
      const matches = DIAGNOSIS_SURGERY_MATCH[d.code];
      return matches && matches.some(m => m.code === procedure.code);
    });

    if (hasMatch) return true;

    // 检查是否为急诊手术（急诊情况下可以没有明确匹配）
    if (procedure.isEmergency) return true;

    // 检查是否为麻醉等基础手术
    if (procedure.code.startsWith('00.')) return true;

    return false;
  }

  /**
   * 生成手术记录列表
   * @param dept 科室
   * @param diagnoses 诊断列表
   * @param admissionTime 入院时间
   * @param dischargeTime 出院时间
   * @returns 手术记录数组
   */
  public generateProcedureList(
    dept: DepartmentType,
    diagnoses: Diagnosis[],
    admissionTime: string,
    dischargeTime: string
  ): Procedure[] {
    const { procedures } = this.generateProcedures(dept, diagnoses, admissionTime, dischargeTime);
    return procedures;
  }
}
