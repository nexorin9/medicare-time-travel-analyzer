/**
 * 医保结算时间旅行分析器 - 模拟数据生成器
 * 负责生成符合医院业务逻辑的模拟患者数据，包括正常和异常场景
 */

import { v4 as uuidv4 } from 'uuid';
import {
  PatientRecord,
  PatientBasicInfo,
  ChargeItem,
  Diagnosis,
  VitalSignRecord,
  DepartmentType,
  ChargeCategory,
  DiagnosisType,
  MockDataConfig,
} from './models';
import { ChargeItemGenerator, DEFAULT_CHARGE_CONFIG } from './ChargeItemGenerator';
import { DiagnosisGenerator, DEFAULT_DIAGNOSIS_CONFIG } from './DiagnosisGenerator';
import { ProcedureGenerator, DEFAULT_PROCEDURE_CONFIG } from './ProcedureGenerator';

/**
 * 模拟数据生成器类
 * 提供生成患者记录、费用明细、诊断、手术等数据的功能
 */
export class MockDataGenerator {
  private config: MockDataConfig;
  private seed: number;
  private chargeItemGenerator: ChargeItemGenerator;
  private diagnosisGenerator: DiagnosisGenerator;
  private procedureGenerator: ProcedureGenerator;

  /**
   * 构造函数
   * @param config 模拟数据配置
   */
  constructor(config: MockDataConfig) {
    this.config = {
      ...config,
      anomalyConfig: {
        costInversionRatio: config.anomalyConfig.costInversionRatio || 0.05,
        diagnosisPostponementRatio: config.anomalyConfig.diagnosisPostponementRatio || 0.05,
        timeJumpRatio: config.anomalyConfig.timeJumpRatio || 0.05,
        timestampErrorRatio: config.anomalyConfig.timestampErrorRatio || 0.05,
      },
    };
    this.seed = Date.now();
    this.chargeItemGenerator = new ChargeItemGenerator(DEFAULT_CHARGE_CONFIG);
    this.diagnosisGenerator = new DiagnosisGenerator(DEFAULT_DIAGNOSIS_CONFIG);
    this.procedureGenerator = new ProcedureGenerator(DEFAULT_PROCEDURE_CONFIG);
  }

  /**
   * 初始化模拟数据生成器
   * @returns 初始化状态
   */
  public initialize(): boolean {
    console.log('[MockDataGenerator] 初始化模拟数据生成器');
    console.log(`[MockDataGenerator] 患者数量: ${this.config.patientCount}`);
    console.log(`[MockDataGenerator] 正常数据比例: ${(this.config.normalRatio * 100).toFixed(0)}%`);
    return true;
  }

  /**
   * 获取当前配置
   * @returns 模拟数据配置
   */
  public getConfig(): MockDataConfig {
    return this.config;
  }

  /**
   * 设置配置
   * @param config 新配置
   */
  public setConfig(config: MockDataConfig): void {
    this.config = {
      ...config,
      anomalyConfig: {
        costInversionRatio: config.anomalyConfig.costInversionRatio || 0.05,
        diagnosisPostponementRatio: config.anomalyConfig.diagnosisPostponementRatio || 0.05,
        timeJumpRatio: config.anomalyConfig.timeJumpRatio || 0.05,
        timestampErrorRatio: config.anomalyConfig.timestampErrorRatio || 0.05,
      },
    };
  }

  /**
   * 生成所有患者记录
   * @returns 患者记录数组
   */
  public generateAllPatients(): PatientRecord[] {
    const patients: PatientRecord[] = [];
    const normalCount = Math.floor(this.config.patientCount * this.config.normalRatio);
    const anomalyCount = this.config.patientCount - normalCount;

    console.log(`[MockDataGenerator] 开始生成患者数据...`);
    console.log(`[MockDataGenerator] 正常患者: ${normalCount}, 异常患者: ${anomalyCount}`);

    // 生成正常患者
    for (let i = 0; i < normalCount; i++) {
      patients.push(this.generateNormalPatient(i));
    }

    // 生成异常患者
    for (let i = 0; i < anomalyCount; i++) {
      patients.push(this.generateAnomalyPatient(normalCount + i));
    }

    console.log(`[MockDataGenerator] 成功生成 ${patients.length} 个患者记录`);
    return patients;
  }

  /**
   * 生成正常场景的患者记录
   * @param index 患者索引
   * @returns 患者记录
   */
  private generateNormalPatient(index: number): PatientRecord {
    // 生成匿名ID供未来使用
    void this.generateAnonymousId(index);
    const admissionTime = this.generateRandomAdmissionTime();
    const dischargeTime = this.generateDischargeTime(admissionTime);

    // 生成患者基本信息
    const patientInfo: PatientBasicInfo = this.generatePatientBasicInfo();

    // 生成科室（按真实分布）
    const mainDept = this.generateDepartment();
    const admitDept = mainDept;
    const dischargeDept = mainDept;

    // 生成住院天数
    const hospitalStayDays = this.calculateHospitalStayDays(admissionTime, dischargeTime);

    // 使用 DiagnosisGenerator 生成诊断序列
    const { admitDiag, inHospitalDiags, dischargeDiag, finalDiags } = this.diagnosisGenerator.generateDiagnosisSequence(
      mainDept,
      admissionTime,
      dischargeTime
    );

    // 使用 ProcedureGenerator 生成手术记录
    const diagnoses = [admitDiag, ...inHospitalDiags, dischargeDiag].filter(Boolean) as Diagnosis[];
    const { procedures, mainProcedure } = this.procedureGenerator.generateProcedures(
      mainDept,
      diagnoses,
      admissionTime,
      dischargeTime
    );

    // 生成费用明细（使用 ChargeItemGenerator，传入诊断信息以实现关联）
    const { chargeItems, totalCharges } = this.chargeItemGenerator.generateChargeItems(
      admissionTime,
      dischargeTime,
      mainDept,
      hospitalStayDays,
      diagnoses
    );

    // 生成生命体征
    const vitalSigns = this.config.enableVitalSigns
      ? this.generateVitalSigns(admissionTime, dischargeTime, hospitalStayDays)
      : [];

    const now = new Date().toISOString();

    return {
      recordId: uuidv4(),
      patientInfo,
      admissionTime,
      dischargeTime,
      hospitalStayDays,
      admitDiag,
      dischargeDiag,
      inHospitalDiags,
      finalDiags,
      procedures,
      mainProcedure,
      totalCharges,
      chargeItems,
      mainDept,
      admitDept,
      dischargeDept,
      vitalSigns,
      admissionType: this.generateAdmissionType(),
      dischargeStatus: this.generateDischargeStatus(),
      createdAt: now,
      updatedAt: now,
    };
  }

  /**
   * 生成异常场景的患者记录
   * @param index 患者索引
   * @returns 患者记录
   */
  private generateAnomalyPatient(index: number): PatientRecord {
    // 生成正常患者
    let patient = this.generateNormalPatient(index);

    // 随机选择一种异常类型（按配置比例）
    const anomalyType = this.selectAnomalyType();

    // 注入异常
    switch (anomalyType) {
      case 'costInversion':
        patient = this.injectCostInversionAnomaly(patient);
        break;
      case 'diagnosisPostponement':
        patient = this.injectDiagnosisPostponementAnomaly(patient);
        break;
      case 'timeJump':
        patient = this.injectTimeJumpAnomaly(patient);
        break;
      case 'timestampError':
        patient = this.injectTimestampErrorAnomaly(patient);
        break;
      default:
        break;
    }

    patient.updatedAt = new Date().toISOString();
    return patient;
  }

  /**
   * 选择异常类型
   * @returns 异常类型
   */
  private selectAnomalyType(): 'costInversion' | 'diagnosisPostponement' | 'timeJump' | 'timestampError' | null {
    const rand = this.random();
    const costRatio = this.config.anomalyConfig.costInversionRatio;
    const diagRatio = costRatio + this.config.anomalyConfig.diagnosisPostponementRatio;
    const timeRatio = diagRatio + this.config.anomalyConfig.timeJumpRatio;

    if (rand < costRatio) return 'costInversion';
    if (rand < diagRatio) return 'diagnosisPostponement';
    if (rand < timeRatio) return 'timeJump';
    return 'timestampError';
  }

  /**
   * 注入费用倒挂异常
   * @param patient 患者记录
   * @returns 注入异常后的患者记录
   */
  private injectCostInversionAnomaly(patient: PatientRecord): PatientRecord {
    // 在出院后生成高额费用
    const dischargeDate = new Date(patient.dischargeTime);
    const extraCostDate = new Date(dischargeDate);
    extraCostDate.setDate(extraCostDate.getDate() + 1); // 出院后1天

    const extraCharge: ChargeItem = {
      itemId: uuidv4(),
      itemCode: 'EXTRA_001',
      itemName: '额外检查费用',
      category: ChargeCategory.CHECKUP,
      unitPrice: 5000,
      quantity: 1,
      totalCost: 5000,
      chargeTime: extraCostDate.toISOString(),
      dept: patient.mainDept,
      operator: 'STAFF_999',
      isDruggable: false,
    };

    patient.chargeItems.push(extraCharge);
    patient.totalCharges += extraCharge.totalCost;

    return patient;
  }

  /**
   * 注入诊断后置异常
   * @param patient 患者记录
   * @returns 注入异常后的患者记录
   */
  private injectDiagnosisPostponementAnomaly(patient: PatientRecord): PatientRecord {
    // 入院诊断为普通疾病，出院诊断为罕见病
    const rareDiseaseDiag: Diagnosis = {
      code: 'I21.000',
      name: '急性前壁心肌梗死',
      time: patient.dischargeTime,
      type: DiagnosisType.DISCHARGE,
      dept: DepartmentType.INTERNAL,
      severity: 'SEVERE',
      isMain: true,
      confidence: 0.95,
    };

    // 修改出院诊断
    patient.dischargeDiag = rareDiseaseDiag;
    patient.finalDiags = [rareDiseaseDiag];

    // 如果没有入院诊断，添加一个普通的
    if (!patient.admitDiag) {
      patient.admitDiag = {
        code: 'J06.900',
        name: '急性上呼吸道感染',
        time: patient.admissionTime,
        type: DiagnosisType.ADMISSION,
        dept: patient.mainDept,
        severity: 'MILD',
        isMain: true,
        confidence: 0.9,
      };
    }

    return patient;
  }

  /**
   * 注入时空跳跃异常（时间戳乱序）
   * @param patient 患者记录
   * @returns 注入异常后的患者记录
   */
  private injectTimeJumpAnomaly(patient: PatientRecord): PatientRecord {
    // 颠倒部分费用时间
    if (patient.chargeItems.length >= 3) {
      const middleIndex = Math.floor(patient.chargeItems.length / 2);
      const tempTime = patient.chargeItems[0].chargeTime;
      patient.chargeItems[0].chargeTime = patient.chargeItems[middleIndex].chargeTime;
      patient.chargeItems[middleIndex].chargeTime = tempTime;
    }

    return patient;
  }

  /**
   * 注入时间戳错误异常（结算时间早于入院）
   * @param patient 患者记录
   * @returns 注入异常后的患者记录
   */
  private injectTimestampErrorAnomaly(patient: PatientRecord): PatientRecord {
    // 修改结算时间早于入院时间
    const admissionDate = new Date(patient.admissionTime);
    const incorrectSettlementTime = new Date(admissionDate);
    incorrectSettlementTime.setDate(incorrectSettlementTime.getDate() - 2);

    // 这个方法不需要修改 patient，由外部在 SettlementRecord 中处理
    return patient;
  }

  /**
   * 生成匿名患者ID
   * @param index 患者索引
   * @returns 匿名化ID
   */
  private generateAnonymousId(index: number): string {
    const prefix = 'PAT_' + Array(6).fill(0).map(() => Math.floor(Math.random() * 10)).join('');
    return `${prefix}_${index.toString().padStart(4, '0')}`;
  }

  /**
   * 生成随机入院时间
   * @returns 入院时间 ISO 字符串
   */
  private generateRandomAdmissionTime(): string {
    const start = new Date(this.config.startDate);
    const end = new Date(this.config.endDate);

    const randomTime = start.getTime() + Math.random() * (end.getTime() - start.getTime());
    return new Date(randomTime).toISOString();
  }

  /**
   * 生成出院时间（入院后1-30天）
   * @param admissionTime 入院时间
   * @returns 出院时间 ISO 字符串
   */
  private generateDischargeTime(admissionTime: string): string {
    const admissionDate = new Date(admissionTime);
    const stayDays = Math.floor(Math.random() * 30) + 1; // 1-30天
    admissionDate.setDate(admissionDate.getDate() + stayDays);
    return admissionDate.toISOString();
  }

  /**
   * 计算住院天数
   * @param admissionTime 入院时间
   * @param dischargeTime 出院时间
   * @returns 住院天数
   */
  private calculateHospitalStayDays(admissionTime: string, dischargeTime: string): number {
    const admissionDate = new Date(admissionTime);
    const dischargeDate = new Date(dischargeTime);
    const diffTime = Math.abs(dischargeDate.getTime() - admissionDate.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  }

  /**
   * 生成患者基本信息
   * @returns 患者基本信息
   */
  private generatePatientBasicInfo(): PatientBasicInfo {
    const gender = this.random() > 0.5 ? 'MALE' : 'FEMALE';
    const age = Math.floor(Math.random() * 80) + 1;
    const name = `患者_${Math.floor(Math.random() * 1000)}`;

    return {
      patientId: uuidv4().substring(0, 16),
      name,
      gender,
      age,
      ageUnit: 'YEAR',
      idCard: `IDCARD_${Math.floor(Math.random() * 10000000000000000)}`,
      contact: `13${Math.floor(Math.random() * 1000000000)}`,
    };
  }

  /**
   * 生成科室（按真实医院分布）
   * @returns 科室类型
   */
  private generateDepartment(): DepartmentType {
    const rand = this.random();
    if (rand < 0.30) return DepartmentType.INTERNAL; // 30% 内科
    if (rand < 0.55) return DepartmentType.SURGERY;  // 25% 外科
    if (rand < 0.65) return DepartmentType.ICU;      // 10% ICU
    if (rand < 0.75) return DepartmentType.EMERGENCY; // 10% 急诊
    if (rand < 0.85) return DepartmentType.OBSTRICS;  // 10% 妇产科
    if (rand < 0.95) return DepartmentType.PEDIATRICS; // 10% 儿科
    return DepartmentType.OTHER;                     // 其他
  }

  /**
   * 生成入院方式
   * @returns 入院方式
   */
  private generateAdmissionType(): 'EMERGENCY' | 'URGENT' | 'ELECTIVE' | 'OBLASTRIC' {
    const rand = this.random();
    if (rand < 0.15) return 'EMERGENCY';    // 15% 急诊
    if (rand < 0.25) return 'URGENT';       // 10% 急症
    if (rand < 0.85) return 'ELECTIVE';     // 60% 择期
    return 'OBLASTRIC';                     // 15% 产科
  }

  /**
   * 生成出院情况
   * @returns 出院情况
   */
  private generateDischargeStatus(): 'CURED' | 'IMPROVED' | 'UNCURED' | 'DIED' | 'TRANSFERRED' {
    const rand = this.random();
    if (rand < 0.60) return 'CURED';        // 60% 治愈
    if (rand < 0.85) return 'IMPROVED';     // 25% 好转
    if (rand < 0.92) return 'UNCURED';      // 7% 未愈
    if (rand < 0.97) return 'TRANSFERRED';  // 5% 转院
    return 'DIED';                          // 3% 死亡
  }


  /**
   * 获取诊断生成器
   * @returns 诊断生成器实例
   */
  public getDiagnosisGenerator(): DiagnosisGenerator {
    return this.diagnosisGenerator;
  }

  /**
   * 获取手术生成器
   * @returns 手术生成器实例
   */
  public getProcedureGenerator(): ProcedureGenerator {
    return this.procedureGenerator;
  }

  /**
   * 生成生命体征记录
   * @param admissionTime 入院时间
   * @param dischargeTime 出院时间
   * @param hospitalStayDays 住院天数
   * @returns 生命体征记录数组
   */
  private generateVitalSigns(
    admissionTime: string,
    dischargeTime: string,
    hospitalStayDays: number
  ): VitalSignRecord[] {
    const vitalSigns: VitalSignRecord[] = [];
    const entryTime = new Date(admissionTime).getTime();
    const exitTime = new Date(dischargeTime).getTime();
    const interval = (exitTime - entryTime) / (hospitalStayDays * 3); // 每天3次

    for (let i = 0; i < hospitalStayDays * 3; i++) {
      const time = new Date(entryTime + i * interval).toISOString();
      vitalSigns.push({
        time,
        bodyTemperature: Math.round((36.3 + Math.random() * 1.2) * 10) / 10,
        systolicPressure: Math.floor(110 + Math.random() * 40),
        diastolicPressure: Math.floor(70 + Math.random() * 20),
        heartRate: Math.floor(65 + Math.random() * 25),
        respiratoryRate: Math.floor(16 + Math.random() * 6),
        oxygenSaturation: Math.floor(95 + Math.random() * 6),
      });
    }

    return vitalSigns;
  }

  /**
   * 生成随机数（0-1）
   * @returns 随机数
   */
  private random(): number {
    const x = Math.sin(this.seed++) * 10000;
    return x - Math.floor(x);
  }
}
