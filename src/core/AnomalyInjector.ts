/**
 * 医保结算时间旅行分析器 - 时间逻辑异常注入器
 * 在正常患者数据基础上注入各种时间逻辑异常，用于测试规则引擎
 */

import { v4 as uuidv4 } from 'uuid';
import {
  PatientRecord,
  ChargeItem,
  Diagnosis,
  DepartmentType,
  ChargeCategory,
  DiagnosisType,
  TimeAnomalyType,
  InjectionIntensity,
  AnomalyInjectionConfig,
} from './models';

/**
 * 时间逻辑异常注入器类
 * 提供多种时间逻辑异常的注入功能
 */
export class AnomalyInjector {
  private config: AnomalyInjectionConfig;

  /**
   * 构造函数
   * @param config 异常注入配置
   */
  constructor(config: AnomalyInjectionConfig = {}) {
    this.config = {
      costInversionRatio: config.costInversionRatio ?? 0.05,
      diagnosisPostponementRatio: config.diagnosisPostponementRatio ?? 0.05,
      timeJumpRatio: config.timeJumpRatio ?? 0.05,
      timestampErrorRatio: config.timestampErrorRatio ?? 0.05,
      maxInjectionCount: config.maxInjectionCount ?? 3,
      enabled: config.enabled ?? true,
    };
  }

  /**
   * 初始化异常注入器
   * @returns 初始化状态
   */
  public initialize(): boolean {
    console.log('[AnomalyInjector] 初始化异常注入器');
    console.log(`[AnomalyInjector] 异常注入配置: ${JSON.stringify(this.config)}`);
    return true;
  }

  /**
   * 获取配置
   * @returns 异常注入配置
   */
  public getConfig(): AnomalyInjectionConfig {
    return this.config;
  }

  /**
   * 设置配置
   * @param config 新配置
   */
  public setConfig(config: AnomalyInjectionConfig): void {
    this.config = {
      ...this.config,
      ...config,
    };
  }

  /**
   * 选择异常注入类型
   * @returns 异常类型
   */
  public selectAnomalyType(): TimeAnomalyType | null {
    if (!this.config.enabled) return null;

    const rand = this.random();
    const costRatio = this.config.costInversionRatio ?? 0.05;
    const diagRatio = costRatio + (this.config.diagnosisPostponementRatio ?? 0.05);
    const timeRatio = diagRatio + (this.config.timeJumpRatio ?? 0.05);

    if (rand < costRatio) return TimeAnomalyType.COST_INVERSION;
    if (rand < diagRatio) return TimeAnomalyType.DIAGNOSIS_POSTPONEMENT;
    if (rand < timeRatio) return TimeAnomalyType.TIME_JUMP;
    return TimeAnomalyType.TIMESTAMP_ERROR;
  }

  /**
   * 注入异常到患者记录
   * @param patient 患者记录
   * @param anomalyType 异常类型（可选，不传则随机选择）
   * @param intensity 注入强度
   * @returns 注入异常后的患者记录
   */
  public injectAnomaly(
    patient: PatientRecord,
    anomalyType?: TimeAnomalyType | null,
    intensity: InjectionIntensity = InjectionIntensity.MEDIUM
  ): PatientRecord {
    if (!this.config.enabled || !anomalyType) return patient;

    console.log(`[AnomalyInjector] 注入异常类型: ${anomalyType}, 强度: ${intensity}`);

    let result = { ...patient, chargeItems: [...patient.chargeItems] };

    switch (anomalyType) {
      case TimeAnomalyType.COST_INVERSION:
        result = this.injectCostInversion(result, intensity);
        break;
      case TimeAnomalyType.DIAGNOSIS_POSTPONEMENT:
        result = this.injectDiagnosisPostponement(result, intensity);
        break;
      case TimeAnomalyType.TIME_JUMP:
        result = this.injectTimeJump(result, intensity);
        break;
      case TimeAnomalyType.TIMESTAMP_ERROR:
        result = this.injectTimestampError(result, intensity);
        break;
      default:
        break;
    }

    result.updatedAt = new Date().toISOString();
    return result;
  }

  /**
   * 注入费用倒挂异常
   * 在出院后生成异常费用，模拟费用倒挂
   * @param patient 患者记录
   * @param intensity 注入强度（LOW/MEDIUM/HIGH）
   * @returns 注入异常后的患者记录
   */
  public injectCostInversion(patient: PatientRecord, intensity: InjectionIntensity = InjectionIntensity.MEDIUM): PatientRecord {
    const dischargeDate = new Date(patient.dischargeTime);

    // 根据强度确定异常费用金额和时间
    let extraCost = 0;
    let daysAfterDischarge = 1;

    switch (intensity) {
      case InjectionIntensity.LOW:
        extraCost = 1000 + Math.floor(Math.random() * 2000); // 1000-3000
        daysAfterDischarge = 1;
        break;
      case InjectionIntensity.MEDIUM:
        extraCost = 3000 + Math.floor(Math.random() * 5000); // 3000-8000
        daysAfterDischarge = 1;
        break;
      case InjectionIntensity.HIGH:
        extraCost = 8000 + Math.floor(Math.random() * 12000); // 8000-20000
        daysAfterDischarge = Math.floor(Math.random() * 3) + 1; // 1-3天后
        break;
    }

    // 生成异常费用明细
    const extraCharge: ChargeItem = {
      itemId: uuidv4(),
      itemCode: `EXTRA_${Math.floor(Math.random() * 1000)}`,
      itemName: '异常费用项_' + uuidv4().substring(0, 8),
      category: ChargeCategory.CHECKUP,
      unitPrice: extraCost,
      quantity: 1,
      totalCost: extraCost,
      chargeTime: new Date(dischargeDate.getTime() + daysAfterDischarge * 24 * 60 * 60 * 1000).toISOString(),
      dept: patient.mainDept,
      operator: 'STAFF_ANALYSIS',
      isDruggable: false,
    };

    // 将异常费用插入到费用列表末尾（模拟出院后产生的费用）
    const newChargeItems = [...patient.chargeItems, extraCharge];

    // 根据强度决定是否打乱费用排序
    if (intensity === InjectionIntensity.HIGH && newChargeItems.length > 2) {
      this.shuffleArray(newChargeItems);
    }

    return {
      ...patient,
      chargeItems: newChargeItems,
      totalCharges: patient.totalCharges + extraCost,
    };
  }

  /**
   * 注入诊断后置异常
   * 入院诊断为普通疾病，出院诊断为高权重罕见病
   * @param patient 患者记录
   * @param intensity 注入强度
   * @returns 注入异常后的患者记录
   */
  public injectDiagnosisPostponement(
    patient: PatientRecord,
    intensity: InjectionIntensity = InjectionIntensity.MEDIUM
  ): PatientRecord {
    // 罕见病映射表（根据强度选择严重程度）
    const rareDiseaseMap: Record<InjectionIntensity, { code: string; name: string }> = {
      [InjectionIntensity.LOW]: { code: 'I24.900', name: '急性心肌炎未特指' },
      [InjectionIntensity.MEDIUM]: { code: 'I21.000', name: '急性前壁心肌梗死' },
      [InjectionIntensity.HIGH]: { code: 'I60.000', name: '蛛网膜下腔出血' },
    };

    const rareDisease = rareDiseaseMap[intensity] ?? rareDiseaseMap[InjectionIntensity.MEDIUM];

    // 入院诊断（普通疾病）
    const normalAdmitDiag: Diagnosis = {
      code: 'J06.900',
      name: '急性上呼吸道感染',
      time: patient.admissionTime,
      type: DiagnosisType.ADMISSION,
      dept: patient.mainDept,
      severity: 'MILD',
      isMain: true,
      confidence: 0.9,
    };

    // 出院诊断（罕见病）
    const rareDischargeDiag: Diagnosis = {
      code: rareDisease.code,
      name: rareDisease.name,
      time: patient.dischargeTime,
      type: DiagnosisType.DISCHARGE,
      dept: patient.mainDept,
      severity: 'SEVERE',
      isMain: true,
      confidence: 0.95,
    };

    // 根据强度决定是否添加中间诊断
    const inHospitalDiags = intensity === InjectionIntensity.HIGH ? this.generateRandomDiagnoses(2) : [];

    return {
      ...patient,
      admitDiag: patient.admitDiag ?? normalAdmitDiag,
      dischargeDiag: rareDischargeDiag,
      inHospitalDiags,
      finalDiags: [rareDischargeDiag],
    };
  }

  /**
   * 注入时空跳跃异常（时间戳乱序）
   * 颠倒部分时间戳的顺序
   * @param patient 患者记录
   * @param intensity 注入强度
   * @returns 注入异常后的患者记录
   */
  public injectTimeJump(patient: PatientRecord, intensity: InjectionIntensity = InjectionIntensity.MEDIUM): PatientRecord {
    const result = { ...patient };

    // 费用时间戳乱序
    if (patient.chargeItems.length >= 2) {
      const chargeItems = [...patient.chargeItems];
      if (intensity === InjectionIntensity.LOW) {
        // 只颠倒两个相邻的费用
        const idx = Math.floor(Math.random() * (chargeItems.length - 1));
        [chargeItems[idx], chargeItems[idx + 1]] = [chargeItems[idx + 1], chargeItems[idx]];
      } else if (intensity === InjectionIntensity.MEDIUM) {
        // 颠倒多个费用
        const count = Math.floor(chargeItems.length / 3);
        for (let i = 0; i < count; i++) {
          const idx = Math.floor(Math.random() * (chargeItems.length - 1));
          [chargeItems[idx], chargeItems[idx + 1]] = [chargeItems[idx + 1], chargeItems[idx]];
        }
      } else {
        // 完全混乱
        this.shuffleArray(chargeItems);
      }
      result.chargeItems = chargeItems;
    }

    // 诊断时间戳乱序
    const diagnoses: Diagnosis[] = [
      patient.admitDiag,
      ...patient.inHospitalDiags,
      patient.dischargeDiag,
    ].filter(Boolean) as Diagnosis[];

    if (diagnoses.length >= 2) {
      if (intensity === InjectionIntensity.HIGH) {
        const newDiagnoses = [...diagnoses];
        this.shuffleArray(newDiagnoses);

        // 重新安排回患者记录
        if (newDiagnoses.length > 0) {
          result.admitDiag = newDiagnoses[0];
          result.inHospitalDiags = newDiagnoses.slice(1, -1);
          result.dischargeDiag = newDiagnoses[newDiagnoses.length - 1];
        }
      }
    }

    result.updatedAt = new Date().toISOString();
    return result;
  }

  /**
   * 注入时间戳错误异常
   * 结算时间早于入院时间
   * @param patient 患者记录
   * @param intensity 注入强度
   * @returns 注入异常后的患者记录
   */
  public injectTimestampError(
    patient: PatientRecord,
    intensity: InjectionIntensity = InjectionIntensity.MEDIUM
  ): PatientRecord {
    const admissionDate = new Date(patient.admissionTime);

    // 根据强度确定时间偏差
    let daysBeforeAdmission = 1;
    if (intensity === InjectionIntensity.LOW) {
      daysBeforeAdmission = 1;
    } else if (intensity === InjectionIntensity.MEDIUM) {
      daysBeforeAdmission = Math.floor(Math.random() * 3) + 1; // 1-3天
    } else {
      daysBeforeAdmission = Math.floor(Math.random() * 7) + 1; // 1-7天
    }

    // 创建一个错误的时间戳
    const incorrectSettlementTime = new Date(admissionDate.getTime() - daysBeforeAdmission * 24 * 60 * 60 * 1000);

    // 为 SettlementRecord 添加错误时间戳（通过扩展属性）
    // 注意：PatientRecord 接口中没有 settlementRecord 字段
    // 这里通过类型断言扩展
    const result = patient as PatientRecord & { settlementRecord?: any };

    result.settlementRecord = {
      settlementId: uuidv4(),
      settlementTime: incorrectSettlementTime.toISOString(),
      drgGroup: `DRG_${Math.floor(Math.random() * 500)}`,
      totalCost: patient.totalCharges,
      medicareCost: Math.floor(patient.totalCharges * 0.7),
      patientPay: patient.totalCharges * 0.3,
      diagnosisCodes: [patient.admitDiag?.code, patient.dischargeDiag?.code].filter(Boolean) as string[],
      procedureCodes: patient.procedures.map(p => p.code),
      calculationMethod: 'DRG',
      status: 'COMPLETED',
    };

    result.updatedAt = new Date().toISOString();
    return result;
  }

  /**
   * 注入组合异常
   * 同时注入多种异常类型
   * @param patient 患者记录
   * @param anomalyTypes 异常类型列表
   * @param intensity 注入强度
   * @returns 注入异常后的患者记录
   */
  public injectMultipleAnomalies(
    patient: PatientRecord,
    anomalyTypes: TimeAnomalyType[],
    intensity: InjectionIntensity = InjectionIntensity.MEDIUM
  ): PatientRecord {
    let result = { ...patient, chargeItems: [...patient.chargeItems] };

    // 根据强度限制注入数量
    const maxCount = Math.min(anomalyTypes.length, this.config.maxInjectionCount ?? 3);

    for (let i = 0; i < maxCount; i++) {
      const type = anomalyTypes[i];
      if (!type) continue;

      switch (type) {
        case TimeAnomalyType.COST_INVERSION:
          result = this.injectCostInversion(result, intensity);
          break;
        case TimeAnomalyType.DIAGNOSIS_POSTPONEMENT:
          result = this.injectDiagnosisPostponement(result, intensity);
          break;
        case TimeAnomalyType.TIME_JUMP:
          result = this.injectTimeJump(result, intensity);
          break;
        case TimeAnomalyType.TIMESTAMP_ERROR:
          result = this.injectTimestampError(result, intensity);
          break;
      }
    }

    return result;
  }

  /**
   * 生成随机诊断序列
   * @param count 诊断数量
   * @returns 诊断数组
   */
  private generateRandomDiagnoses(count: number): Diagnosis[] {
    const commonDiagnoses = [
      { code: 'J06.900', name: '急性上呼吸道感染' },
      { code: 'F41.900', name: '神经症性障碍' },
      { code: 'M54.500', name: '腰痛' },
      { code: 'I10.900', name: '高血压病' },
      { code: 'E11.900', name: '2型糖尿病' },
    ];

    const diagnoses: Diagnosis[] = [];
    for (let i = 0; i < count; i++) {
      const diag = commonDiagnoses[Math.floor(Math.random() * commonDiagnoses.length)];
      diagnoses.push({
        code: diag.code,
        name: diag.name,
        time: new Date().toISOString(),
        type: DiagnosisType.IN_HOSPITAL,
        dept: DepartmentType.INTERNAL,
        severity: 'MILD',
        isMain: false,
        confidence: 0.8,
      });
    }

    return diagnoses;
  }

  /**
   * Fisher-Yates 洗牌算法
   * @param array 数组
   * @returns 洗牌后的数组
   */
  private shuffleArray<T>(array: T[]): T[] {
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  }

  /**
   * 生成随机数（0-1）
   * @returns 随机数
   */
  private random(): number {
    return Math.random();
  }
}

/**
 * 默认异常注入器配置
 */
export const DEFAULT_ANOMALY_INJECTOR_CONFIG: AnomalyInjectionConfig = {
  costInversionRatio: 0.05,
  diagnosisPostponementRatio: 0.05,
  timeJumpRatio: 0.05,
  timestampErrorRatio: 0.05,
  maxInjectionCount: 3,
  enabled: true,
};

/**
 * 创建默认异常注入器
 * @returns 异常注入器实例
 */
export function createDefaultAnomalyInjector(): AnomalyInjector {
  return new AnomalyInjector(DEFAULT_ANOMALY_INJECTOR_CONFIG);
}
