/**
 * 医保结算时间旅行分析器 - 数据验证模块
 * 负责验证患者记录的数据完整性、一致性和时间顺序
 */

import {
  PatientRecord,
  ValidationError,
  ValidationWarning,
  ValidationReport,
  Diagnosis,
  DepartmentType,
} from './models';

/**
 * 数据验证规则配置
 */
export interface ValidationConfig {
  // 是否检查必填字段
  checkRequiredFields: boolean;
  // 是否检查数据一致性
  checkConsistency: boolean;
  // 是否检查时间顺序
  checkTimeOrder: boolean;
  // 是否检查诊断-手术匹配
  checkDiagnosisProcedureMatch: boolean;
  // 时间顺序严格模式（是否允许短时间内的前后误差）
  strictTimeOrder: boolean;
}

/**
 * 默认验证配置
 */
export const DEFAULT_VALIDATION_CONFIG: ValidationConfig = {
  checkRequiredFields: true,
  checkConsistency: true,
  checkTimeOrder: true,
  checkDiagnosisProcedureMatch: true,
  strictTimeOrder: false,
};

/**
 * 数据验证器类
 * 提供数据完整性、一致性和时间顺序的验证功能
 */
export class DataValidator {
  private config: ValidationConfig;

  /**
   * 构造函数
   * @param config 验证配置
   */
  constructor(config: ValidationConfig = DEFAULT_VALIDATION_CONFIG) {
    this.config = { ...config };
  }

  /**
   * 获取配置
   * @returns 验证配置
   */
  public getConfig(): ValidationConfig {
    return this.config;
  }

  /**
   * 设置配置
   * @param config 新配置
   */
  public setConfig(config: Partial<ValidationConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * 验证单个患者记录
   * @param patient 患者记录
   * @param fileId 文件ID（用于报告定位）
   * @returns 验证报告
   */
  public validatePatient(patient: PatientRecord, fileId: string = 'unknown'): ValidationReport {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    // 1. 必填字段检查
    if (this.config.checkRequiredFields) {
      this.checkRequiredFields(patient, errors);
    }

    // 2. 数据一致性检查
    if (this.config.checkConsistency) {
      this.checkDataConsistency(patient, errors, warnings);
    }

    // 3. 时间顺序检查
    if (this.config.checkTimeOrder) {
      this.checkTimeOrder(patient, errors, warnings);
    }

    // 4. 诊断-手术匹配检查
    if (this.config.checkDiagnosisProcedureMatch) {
      this.checkDiagnosisProcedureMatch(patient, warnings);
    }

    // 计算验证结果
    const isValid = errors.length === 0;

    return {
      isValid,
      fileId,
      recordsValidated: 1,
      errors,
      warnings,
    };
  }

  /**
   * 批量验证多个患者记录
   * @param patients 患者记录数组
   * @returns 验证报告数组
   */
  public validateBatch(patients: PatientRecord[]): ValidationReport[] {
    return patients.map((patient, index) =>
      this.validatePatient(patient, `patient_${index + 1}`)
    );
  }

  /**
   * 检查必填字段
   * @param patient 患者记录
   * @param errors 错误列表（传出参数）
   */
  private checkRequiredFields(patient: PatientRecord, errors: ValidationError[]): void {
    // 基本信息检查
    if (!patient.recordId || patient.recordId.trim() === '') {
      errors.push({
        field: 'recordId',
        message: '记录ID为空',
        severity: 'FATAL',
      });
    }

    if (!patient.patientInfo?.patientId) {
      errors.push({
        field: 'patientInfo.patientId',
        message: '患者ID为空',
        severity: 'FATAL',
      });
    }

    if (!patient.patientInfo?.name) {
      errors.push({
        field: 'patientInfo.name',
        message: '患者姓名为空',
        severity: 'ERROR',
      });
    }

    // 住院时间检查
    if (!patient.admissionTime) {
      errors.push({
        field: 'admissionTime',
        message: '入院时间为空',
        severity: 'FATAL',
      });
    }

    if (!patient.dischargeTime) {
      errors.push({
        field: 'dischargeTime',
        message: '出院时间为空',
        severity: 'FATAL',
      });
    }

    // 费用信息检查
    if (!patient.chargeItems || patient.chargeItems.length === 0) {
      errors.push({
        field: 'chargeItems',
        message: '费用明细为空',
        severity: 'ERROR',
        recordId: patient.recordId,
      });
    } else {
      // 检查费用明细的必填字段
      patient.chargeItems.forEach((item, index) => {
        if (!item.itemId) {
          errors.push({
            field: `chargeItems[${index}].itemId`,
            message: '费用明细项ID为空',
            severity: 'ERROR',
            recordId: patient.recordId,
          });
        }
        if (!item.chargeTime) {
          errors.push({
            field: `chargeItems[${index}].chargeTime`,
            message: '费用时间为空',
            severity: 'ERROR',
            recordId: patient.recordId,
          });
        }
        if (item.totalCost !== item.unitPrice * item.quantity) {
          errors.push({
            field: `chargeItems[${index}].totalCost`,
            message: `费用计算错误：总价(${item.totalCost}) != 单价(${item.unitPrice}) * 数量(${item.quantity})`,
            severity: 'ERROR',
            recordId: patient.recordId,
          });
        }
      });
    }

    // 科室信息检查
    if (!patient.mainDept) {
      errors.push({
        field: 'mainDept',
        message: '主诊科室为空',
        severity: 'ERROR',
        recordId: patient.recordId,
      });
    }
  }

  /**
   * 检查数据一致性
   * @param patient 患者记录
   * @param errors 错误列表（传出参数）
   * @param warnings 警告列表（传出参数）
   */
  private checkDataConsistency(
    patient: PatientRecord,
    errors: ValidationError[],
    warnings: ValidationWarning[]
  ): void {
    // 1. 住院天数检查
    const expectedDays = this.calculateHospitalStayDays(
      patient.admissionTime,
      patient.dischargeTime
    );
    if (patient.hospitalStayDays !== expectedDays) {
      errors.push({
        field: 'hospitalStayDays',
        message: `住院天数不一致：记录为${patient.hospitalStayDays}天，实际计算为${expectedDays}天`,
        severity: 'ERROR',
        recordId: patient.recordId,
      });
    }

    // 2. 总费用检查
    const expectedTotal = patient.chargeItems.reduce((sum, item) => sum + item.totalCost, 0);
    if (Math.abs(patient.totalCharges - expectedTotal) > 0.01) {
      errors.push({
        field: 'totalCharges',
        message: `总费用不一致：记录为${patient.totalCharges}，实际计算为${expectedTotal}`,
        severity: 'ERROR',
        recordId: patient.recordId,
      });
    }

    // 3. 诊断序列检查
    this.checkDiagnosisSequence(patient, errors);

    // 4. 性别与年龄一致性检查（基础检查）
    if (patient.patientInfo?.gender === 'FEMALE' && patient.patientInfo?.age < 12) {
      warnings.push({
        field: 'patientInfo.age',
        message: '女性患者年龄小于12岁，建议核查',
        recordId: patient.recordId,
      });
    }
  }

  /**
   * 检查诊断序列逻辑
   * @param patient 患者记录
   * @param errors 错误列表（传出参数）
   */
  private checkDiagnosisSequence(
    patient: PatientRecord,
    errors: ValidationError[]
  ): void {
    const diagnoses: { diag: Diagnosis; type: string }[] = [
      { diag: patient.admitDiag, type: 'admitDiag' },
      ...patient.inHospitalDiags.map(d => ({ diag: d, type: 'inHospitalDiags' })),
      { diag: patient.dischargeDiag, type: 'dischargeDiag' },
    ].filter((d): d is { diag: Diagnosis; type: string } => d.diag !== undefined);

    // 检查诊断时间是否有序
    for (let i = 0; i < diagnoses.length - 1; i++) {
      const current = new Date(diagnoses[i].diag.time);
      const next = new Date(diagnoses[i + 1].diag.time);

      // 允许一定的时间误差（1分钟）
      const diffMs = next.getTime() - current.getTime();
      const allowedDiff = this.config.strictTimeOrder ? 0 : 60 * 1000; // 1分钟

      if (diffMs < -allowedDiff) {
        errors.push({
          field: `${diagnoses[i + 1].type}.time`,
          message: `诊断时间顺序错误：${diagnoses[i + 1].diag.name} (${diagnoses[i + 1].diag.time}) 早于 ${diagnoses[i].diag.name} (${diagnoses[i].diag.time})`,
          severity: 'ERROR',
          recordId: patient.recordId,
        });
      }
    }

    // 检查入院诊断和出院诊断是否都存在
    if (!patient.admitDiag && !patient.dischargeDiag) {
      errors.push({
        field: 'diagnosis',
        message: '入院诊断和出院诊断均缺失',
        severity: 'FATAL',
        recordId: patient.recordId,
      });
    }

    // 检查出院诊断是否存在（出院诊断应存在）
    if (!patient.dischargeDiag) {
      errors.push({
        field: 'dischargeDiag',
        message: '出院诊断缺失',
        severity: 'ERROR',
        recordId: patient.recordId,
      });
    }
  }

  /**
   * 检查时间顺序
   * @param patient 患者记录
   * @param errors 错误列表（传出参数）
   * @param warnings 警告列表（传出参数）
   */
  private checkTimeOrder(
    patient: PatientRecord,
    errors: ValidationError[],
    warnings: ValidationWarning[]
  ): void {
    const admissionTime = new Date(patient.admissionTime);
    const dischargeTime = new Date(patient.dischargeTime);

    // 1. 入院时间早于出院时间检查
    if (admissionTime.getTime() >= dischargeTime.getTime()) {
      errors.push({
        field: 'timeRange',
        message: `时间范围错误：入院时间(${patient.admissionTime}) 晚于或等于出院时间(${patient.dischargeTime})`,
        severity: 'FATAL',
        recordId: patient.recordId,
      });
    }

    // 2. 费用时间在住院期间检查
    patient.chargeItems.forEach((item, index) => {
      const chargeTime = new Date(item.chargeTime);

      // 允许一定的时间误差（1小时）
      const allowedDiff = this.config.strictTimeOrder ? 0 : 60 * 60 * 1000; // 1小时

      if (chargeTime.getTime() < admissionTime.getTime() - allowedDiff) {
        errors.push({
          field: `chargeItems[${index}].chargeTime`,
          message: `费用时间早于入院时间：${item.itemName} (${item.chargeTime}) 早于入院时间 (${patient.admissionTime})`,
          severity: 'ERROR',
          recordId: patient.recordId,
        });
      }

      if (chargeTime.getTime() > dischargeTime.getTime() + allowedDiff) {
        warnings.push({
          field: `chargeItems[${index}].chargeTime`,
          message: `费用时间晚于出院时间：${item.itemName} (${item.chargeTime}) 晚于出院时间 (${patient.dischargeTime})，可能为出院后费用`,
          recordId: patient.recordId,
        });
      }
    });

    // 3. 诊断时间在住院期间检查
    const diagnoses: { diag: Diagnosis; time: string }[] = [
      patient.admitDiag && { diag: patient.admitDiag, time: patient.admitDiag.time },
      ...patient.inHospitalDiags.map(d => ({ diag: d, time: d.time })),
      patient.dischargeDiag && { diag: patient.dischargeDiag, time: patient.dischargeDiag.time },
    ].filter(Boolean) as { diag: Diagnosis; time: string }[];

    diagnoses.forEach(({ diag, time }, index) => {
      const diagTime = new Date(time);

      // 允许一定的时间误差（1小时）
      const allowedDiff = this.config.strictTimeOrder ? 0 : 60 * 60 * 1000;

      if (diagTime.getTime() < admissionTime.getTime() - allowedDiff) {
        errors.push({
          field: `diagnosis[${index}].time`,
          message: `诊断时间(${diag.name})早于入院时间`,
          severity: 'ERROR',
          recordId: patient.recordId,
        });
      }

      if (diagTime.getTime() > dischargeTime.getTime() + allowedDiff) {
        errors.push({
          field: `diagnosis[${index}].time`,
          message: `诊断时间(${diag.name})晚于出院时间`,
          severity: 'ERROR',
          recordId: patient.recordId,
        });
      }
    });

    // 4. 生命体征时间在住院期间检查
    patient.vitalSigns.forEach((vs, index) => {
      const vsTime = new Date(vs.time);

      const allowedDiff = this.config.strictTimeOrder ? 0 : 60 * 60 * 1000;

      if (vsTime.getTime() < admissionTime.getTime() - allowedDiff) {
        errors.push({
          field: `vitalSigns[${index}].time`,
          message: `生命体征时间早于入院时间`,
          severity: 'ERROR',
          recordId: patient.recordId,
        });
      }

      if (vsTime.getTime() > dischargeTime.getTime() + allowedDiff) {
        errors.push({
          field: `vitalSigns[${index}].time`,
          message: `生命体征时间晚于出院时间`,
          severity: 'ERROR',
          recordId: patient.recordId,
        });
      }
    });
  }

  /**
   * 检查诊断-手术匹配
   * @param patient 患者记录
   * @param warnings 警告列表（传出参数）
   */
  private checkDiagnosisProcedureMatch(
    patient: PatientRecord,
    warnings: ValidationWarning[]
  ): void {
    // 检查主诊断与主手术的匹配
    if (patient.admitDiag && patient.mainProcedure) {
      const diagCode = patient.admitDiag.code;
      const procCode = patient.mainProcedure.code;

      // 基础匹配规则：外科手术通常对应外科诊断
      if (
        patient.mainDept === DepartmentType.SURGERY &&
        !this.isSurgeryRelatedToDiagnosis(procCode, diagCode)
      ) {
        warnings.push({
          field: 'mainProcedure',
          message: `主手术(${patient.mainProcedure.name})与入院诊断(${patient.admitDiag.name})的关联性较弱`,
          recordId: patient.recordId,
        });
      }
    }

    // 检查诊断科室与手术科室匹配
    if (patient.mainProcedure && patient.dischargeDiag) {
      const diagDept = patient.dischargeDiag.dept || patient.mainDept;
      const procDept = patient.mainProcedure.dept;

      if (diagDept !== procDept) {
        warnings.push({
          field: 'mainProcedure.dept',
          message: `手术科室(${procDept})与出院诊断科室(${diagDept})不匹配`,
          recordId: patient.recordId,
        });
      }
    }

    // 检查急诊手术的诊断
    patient.procedures.forEach((proc, index) => {
      if (proc.isEmergency && patient.admitDiag) {
        // 急诊手术通常对应急诊或严重诊断
        const diagCode = patient.admitDiag.code;
        if (!this.isEmergencyProcedureRelatedToDiagnosis(proc.code, diagCode)) {
          warnings.push({
            field: `procedures[${index}].isEmergency`,
            message: `急诊手术(${proc.name})与入院诊断(${patient.admitDiag?.name})的关联性需核实`,
            recordId: patient.recordId,
          });
        }
      }
    });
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
   * 检查手术是否与诊断相关（简化规则）
   * @param procCode 手术代码
   * @param diagCode 诊断代码
   * @returns 是否相关
   */
  private isSurgeryRelatedToDiagnosis(procCode: string, diagCode: string): boolean {
    // 基于代码前缀的简单匹配规则
    const diagPrefix = diagCode.substring(0, 3);
    const procPrefixMap: Record<string, string[]> = {
      I21: ['00', '01', '02', '03', '04', '05', '06', '07', '08', '09'], // 急性心肌梗死对应的心脏手术
      K4: ['00', '01', '02', '03', '04', '05', '06', '07', '08', '09'], // 疝手术
      M5: ['00', '01', '02', '03', '04', '05', '06', '07', '08', '09'], // 背痛对应的脊柱手术
      J0: ['00', '01', '02', '03', '04', '05', '06', '07', '08', '09'], // 呼吸系统手术
      J4: ['00', '01', '02', '03', '04', '05', '06', '07', '08', '09'],
      I10: ['00', '01', '02', '03', '04', '05', '06', '07', '08', '09'], // 高血压相关
    };

    if (procPrefixMap[diagPrefix]) {
      return true;
    }

    // 如果手术代码以特定前缀开头，认为是外科手术
    if (procCode.startsWith('00') || procCode.startsWith('01') || procCode.startsWith('02')) {
      return true;
    }

    return false;
  }

  /**
   * 检查急诊手术是否与诊断相关
   * @param procCode 手术代码
   * @param diagCode 诊断代码
   * @returns 是否相关
   */
  private isEmergencyProcedureRelatedToDiagnosis(procCode: string, diagCode: string): boolean {
    // 急诊手术常见对应诊断
    const emergencyProcedures = ['00', '01', '02', '03', '04', '05', '06', '07', '08', '09'];
    const emergencyDiagnoses = [
      'S00',
      'S01',
      'S02',
      'S03',
      'S04',
      'S05',
      'S06',
      'S07',
      'S08',
      'S09', // 头损伤
      'T00',
      'T01',
      'T02',
      'T03',
      'T04',
      'T05',
      'T06',
      'T07',
      'T08',
      'T09', // 躯干损伤
      'R00',
      'R01',
      'R02',
      'R03', // 循环系统症状
      'R50',
      'R51', // 发热、头痛
    ];

    // 简单检查：如果诊断代码在急诊诊断列表中，认为相关
    for (const diag of emergencyDiagnoses) {
      if (diagCode.startsWith(diag)) {
        return true;
      }
    }

    // 如果手术代码在急诊手术列表中，也认为相关
    for (const proc of emergencyProcedures) {
      if (procCode.startsWith(proc)) {
        return true;
      }
    }

    return false;
  }

  /**
   * 生成验证报告摘要
   * @param reports 验证报告数组
   * @returns 摘要信息
   */
  public generateValidationSummary(reports: ValidationReport[]): string {
    const total = reports.length;
    const valid = reports.filter(r => r.isValid).length;
    const invalid = total - valid;
    const totalErrors = reports.reduce((sum, r) => sum + r.errors.length, 0);
    const totalWarnings = reports.reduce((sum, r) => sum + r.warnings.length, 0);

    let summary = '════════════════════════════════════════\n';
    summary += '          数据验证报告摘要\n';
    summary += '════════════════════════════════════════\n\n';
    summary += `总记录数: ${total}\n`;
    summary += `通过验证: ${valid} ( ${(valid / total * 100).toFixed(1)}% )\n`;
    summary += `未通过验证: ${invalid} ( ${(invalid / total * 100).toFixed(1)}% )\n`;
    summary += `错误数: ${totalErrors}\n`;
    summary += `警告数: ${totalWarnings}\n`;

    if (totalErrors > 0) {
      summary += '\n⚠️  详细错误列表:\n';
      reports.forEach(report => {
        if (report.errors.length > 0) {
          summary += `  - ${report.fileId}:\n`;
          report.errors.forEach(error => {
            summary += `      [${error.severity}] ${error.field}: ${error.message}\n`;
          });
        }
      });
    }

    if (totalWarnings > 0) {
      summary += '\n⚠️  详细警告列表:\n';
      reports.forEach(report => {
        if (report.warnings.length > 0) {
          summary += `  - ${report.fileId}:\n`;
          report.warnings.forEach(warning => {
            summary += `      [WARNING] ${warning.field}: ${warning.message}\n`;
          });
        }
      });
    }

    summary += '\n════════════════════════════════════════\n';

    return summary;
  }
}
