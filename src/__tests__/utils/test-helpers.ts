/**
 * 测试工具函数
 * 提供 mock 数据生成功能，用于单元测试
 */

import { v4 as uuidv4 } from 'uuid';
import {
  PatientRecord,
  PatientBasicInfo,
  ChargeItem,
  Diagnosis,
  DiagnosisType,
  DepartmentType,
  ChargeCategory,
  Procedure,
  ProcedureCategory,
  VitalSignRecord,
} from '@core/models';

/**
 * 创建测试用的患者基本信息
 */
export function createPatientBasicInfo(overrides?: Partial<PatientBasicInfo>): PatientBasicInfo {
  return {
    patientId: overrides?.patientId || `PAT_${uuidv4().substring(0, 8)}`,
    name: overrides?.name || '测试患者',
    gender: overrides?.gender || 'MALE',
    age: overrides?.age || 65,
    ageUnit: overrides?.ageUnit || 'YEAR',
    idCard: overrides?.idCard || `IDCARD_${Math.floor(Math.random() * 10000000000000000)}`,
    contact: overrides?.contact || '13800138000',
    ...overrides,
  };
}

/**
 * 创建测试用的诊断记录
 */
export function createDiagnosis(overrides?: Partial<Diagnosis>): Diagnosis {
  return {
    code: overrides?.code || 'I21.000',
    name: overrides?.name || '急性前壁心肌梗死',
    time: overrides?.time || new Date().toISOString(),
    type: overrides?.type || DiagnosisType.DISCHARGE,
    dept: overrides?.dept || DepartmentType.INTERNAL,
    severity: overrides?.severity || 'SEVERE',
    isMain: overrides?.isMain ?? true,
    confidence: overrides?.confidence ?? 0.95,
  };
}

/**
 * 创建测试用的费用明细
 */
export function createChargeItem(overrides?: Partial<ChargeItem>): ChargeItem {
  return {
    itemId: overrides?.itemId || uuidv4(),
    itemCode: overrides?.itemCode || 'ITEM_001',
    itemName: overrides?.itemName || '检查费用',
    category: overrides?.category || ChargeCategory.CHECKUP,
    unitPrice: overrides?.unitPrice ?? 100,
    quantity: overrides?.quantity ?? 1,
    totalCost: overrides?.totalCost ?? 100,
    chargeTime: overrides?.chargeTime || new Date().toISOString(),
    dept: overrides?.dept || DepartmentType.INTERNAL,
    operator: overrides?.operator || 'STAFF_001',
    isDruggable: overrides?.isDruggable ?? true,
    druggableRate: overrides?.druggableRate,
    ...overrides,
  };
}

/**
 * 创建测试用的手术记录
 */
export function createProcedure(overrides?: Partial<Procedure>): Procedure {
  return {
    code: overrides?.code || '00.1000',
    name: overrides?.name || '经皮冠状动脉介入治疗',
    time: overrides?.time || new Date().toISOString(),
    category: overrides?.category || ProcedureCategory.SURGICAL,
    dept: overrides?.dept || DepartmentType.SURGERY,
    surgeon: overrides?.surgeon || 'DR_001',
    assistant: overrides?.assistant,
    duration: overrides?.duration ?? 60,
    anesthesiaType: overrides?.anesthesiaType || 'GENERAL',
    isEmergency: overrides?.isEmergency ?? false,
    outcome: overrides?.outcome ?? 'SUCCESS',
    confidence: overrides?.confidence ?? 0.9,
    ...overrides,
  };
}

/**
 * 创建测试用的生命体征记录
 */
export function createVitalSign(overrides?: Partial<VitalSignRecord>): VitalSignRecord {
  return {
    time: overrides?.time || new Date().toISOString(),
    bodyTemperature: overrides?.bodyTemperature ?? 36.5,
    systolicPressure: overrides?.systolicPressure ?? 120,
    diastolicPressure: overrides?.diastolicPressure ?? 80,
    heartRate: overrides?.heartRate ?? 75,
    respiratoryRate: overrides?.respiratoryRate ?? 18,
    oxygenSaturation: overrides?.oxygenSaturation ?? 98,
    ...overrides,
  };
}

/**
 * 创建正常患者记录（默认数据）
 */
export function createNormalPatientRecord(overrides?: Partial<PatientRecord>): PatientRecord {
  const admissionTime = new Date().toISOString();
  const dischargeTime = new Date(Date.now() + 86400000 * 7).toISOString(); // 7天后

  return {
    recordId: overrides?.recordId || uuidv4(),
    patientInfo: overrides?.patientInfo || createPatientBasicInfo(),
    admissionTime: overrides?.admissionTime || admissionTime,
    dischargeTime: overrides?.dischargeTime || dischargeTime,
    hospitalStayDays: overrides?.hospitalStayDays ?? 7,
    admitDiag: overrides?.admitDiag || createDiagnosis({ type: DiagnosisType.ADMISSION, isMain: false }),
    dischargeDiag: overrides?.dischargeDiag || createDiagnosis({ type: DiagnosisType.DISCHARGE, isMain: true }),
    inHospitalDiags: overrides?.inHospitalDiags ?? [],
    finalDiags: overrides?.finalDiags ?? [],
    procedures: overrides?.procedures ?? [],
    mainProcedure: overrides?.mainProcedure,
    totalCharges: overrides?.totalCharges ?? 10000,
    chargeItems: overrides?.chargeItems ?? [
      createChargeItem({ totalCost: 5000, itemName: '常规检查', chargeTime: admissionTime }),
      createChargeItem({ totalCost: 3000, itemName: '治疗费用', chargeTime: admissionTime }),
      createChargeItem({ totalCost: 2000, itemName: '药品费用', chargeTime: admissionTime }),
    ],
    mainDept: overrides?.mainDept || DepartmentType.INTERNAL,
    admitDept: overrides?.admitDept || DepartmentType.INTERNAL,
    dischargeDept: overrides?.dischargeDept || DepartmentType.INTERNAL,
    vitalSigns: overrides?.vitalSigns ?? [createVitalSign()],
    admissionType: overrides?.admissionType || 'ELECTIVE',
    dischargeStatus: overrides?.dischargeStatus || 'CURED',
    createdAt: overrides?.createdAt || new Date().toISOString(),
    updatedAt: overrides?.updatedAt || new Date().toISOString(),
  };
}

/**
 * 创建有费用倒挂异常的患者记录
 */
export function createCostInversionPatientRecord(overrides?: Partial<PatientRecord>): PatientRecord {
  const normalPatient = createNormalPatientRecord(overrides);

  // 添加出院后的高额费用
  const dischargeDate = new Date(normalPatient.dischargeTime);
  const postDischargeTime = new Date(dischargeDate);
  postDischargeTime.setDate(postDischargeTime.getDate() + 1);

  normalPatient.chargeItems.push(
    createChargeItem({
      itemName: '出院后高额检查',
      totalCost: 15000, // 远高于出院前费用
      chargeTime: postDischargeTime.toISOString(),
    })
  );
  normalPatient.totalCharges += 15000;

  return normalPatient;
}

/**
 * 创建有诊断后置异常的患者记录
 */
export function createDiagnosisPostponementPatientRecord(overrides?: Partial<PatientRecord>): PatientRecord {
  const normalPatient = createNormalPatientRecord(overrides);

  // 入院诊断为普通疾病
  normalPatient.admitDiag = createDiagnosis({
    type: DiagnosisType.ADMISSION,
    code: 'J06.900',
    name: '急性上呼吸道感染',
    isMain: true,
    severity: 'MILD',
  });

  // 出院诊断为罕见病
  normalPatient.dischargeDiag = createDiagnosis({
    type: DiagnosisType.DISCHARGE,
    code: 'I21.000',
    name: '急性前壁心肌梗死',
    isMain: true,
    severity: 'SEVERE',
  });

  normalPatient.finalDiags = [normalPatient.dischargeDiag];

  return normalPatient;
}

/**
 * 创建有时间跳跃异常的患者记录
 */
export function createTimeJumpPatientRecord(overrides?: Partial<PatientRecord>): PatientRecord {
  const normalPatient = createNormalPatientRecord(overrides);

  // 颠倒部分费用时间
  if (normalPatient.chargeItems.length >= 2) {
    const tempTime = normalPatient.chargeItems[0].chargeTime;
    normalPatient.chargeItems[0].chargeTime = normalPatient.chargeItems[1].chargeTime;
    normalPatient.chargeItems[1].chargeTime = tempTime;
  }

  return normalPatient;
}

/**
 * 创建批量正常患者数据
 */
export function createBatchNormalPatients(count: number = 5): PatientRecord[] {
  return Array.from({ length: count }, (_, i) =>
    createNormalPatientRecord({
      recordId: `REC_${i.toString().padStart(3, '0')}`,
      admissionTime: new Date(Date.now() - 86400000 * (i + 1)).toISOString(),
      dischargeTime: new Date(Date.now() - 86400000 * (i + 1) + 86400000 * 5).toISOString(),
      hospitalStayDays: 5,
    })
  );
}

/**
 * 创建带时间范围的患者记录
 */
export function createPatientWithTimeRange(
  admissionTime: string,
  dischargeTime: string,
  overrides?: Partial<PatientRecord>
): PatientRecord {
  const days = Math.ceil((new Date(dischargeTime).getTime() - new Date(admissionTime).getTime()) / 86400000);
  return createNormalPatientRecord({
    admissionTime,
    dischargeTime,
    hospitalStayDays: days,
    ...overrides,
  });
}

/**
 * 将测试结果转换为成功/失败状态
 */
export function assertTestResult(result: { passed: boolean }, expectedPassed: boolean = true): boolean {
  const passed = result.passed === expectedPassed;
  return passed;
}

/**
 * 清空控制台输出（用于测试）
 */
export function clearConsole(): void {
  // 在 Node.js 环境中清空控制台
  process.stdout.write('\x1Bc');
}
