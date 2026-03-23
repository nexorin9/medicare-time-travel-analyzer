/**
 * 医保结算时间旅行分析器 - 数据清理和预处理工具
 * 提供缺失值处理、数据格式标准化、时间戳解析、数据转换等功能
 */

import {
  PatientRecord,
  ChargeItem,
  Diagnosis,
  Procedure,
  VitalSignRecord,
  DepartmentType,
  ChargeCategory,
  DiagnosisType,
  ProcedureCategory,
} from '../core/models';

/**
 * 清理器配置
 */
export interface CleanerConfig {
  // 缺失值处理策略
  missingValueStrategy?: 'remove' | 'fill' | 'ignore';
  fillValue?: string | number;

  // 时间戳处理
  normalizeTimestamps?: boolean;
  forceSortedTimestamps?: boolean;

  // 数据范围验证
  validateChargeRanges?: boolean;
  validateDiagnosisSequence?: boolean;

  // 数据转换选项
  stripWhitespace?: boolean;
  lowercaseEnums?: boolean;
}

/**
 * 默认配置
 */
export const DEFAULT_CLEANER_CONFIG: CleanerConfig = {
  missingValueStrategy: 'fill',
  normalizeTimestamps: true,
  forceSortedTimestamps: false,
  validateChargeRanges: true,
  validateDiagnosisSequence: true,
  stripWhitespace: true,
  lowercaseEnums: true,
};

/**
 * 清理结果
 */
export interface CleaningResult {
  success: boolean;
  recordsProcessed: number;
  recordsCleaned: number;
  recordsInvalid: number;
  warnings: CleaningWarning[];
  errors: CleaningError[];
}

/**
 * 清理警告
 */
export interface CleaningWarning {
  recordId: string;
  field: string;
  message: string;
  originalValue?: any;
  fixedValue?: any;
}

/**
 * 清理错误
 */
export interface CleaningError {
  recordId: string;
  field: string;
  message: string;
  severity: 'WARNING' | 'ERROR' | 'FATAL';
}

/**
 * 清理操作记录（用于内部传递）
 */
interface CleaningAction {
  type: 'warning' | 'error';
  recordId: string;
  field: string;
  message: string;
  originalValue?: any;
  fixedValue?: any;
  severity?: 'WARNING' | 'ERROR' | 'FATAL';
}

/**
 * 数据清理器
 */
export class DataCleaner {
  private config: CleanerConfig;
  private actions: CleaningAction[] = [];

  constructor(config: CleanerConfig = {}) {
    this.config = { ...DEFAULT_CLEANER_CONFIG, ...config };
  }

  /**
   * 清理单个患者记录
   * @param record 原始患者记录
   * @returns 清理后的记录和清理结果
   */
  cleanPatientRecord(record: PatientRecord): { record: PatientRecord; result: CleaningResult } {
    this.actions = [];

    let cleaned = { ...record };

    // 清理患者基本信息
    cleaned = this.cleanPatientInfo(cleaned);

    // 清理诊断信息
    cleaned = this.cleanDiagnoses(cleaned);

    // 清理手术信息
    cleaned = this.cleanProcedures(cleaned);

    // 清理费用明细
    cleaned = this.cleanChargeItems(cleaned);

    // 清理生命体征
    cleaned = this.cleanVitalSigns(cleaned);

    // 清理时间戳
    cleaned = this.cleanTimestamps(cleaned);

    // 验证数据完整性
    const validationErrors = this.validateCleanedRecord(cleaned);
    this.actions.push(
      ...validationErrors.map((e): CleaningAction => ({
        type: e.severity === 'FATAL' ? 'error' : 'warning',
        recordId: e.recordId,
        field: e.field,
        message: e.message,
        severity: e.severity as 'WARNING' | 'ERROR' | 'FATAL',
      }))
    );

    // 构建结果
    const result: CleaningResult = {
      success: !this.actions.some((a) => (a as any).severity === 'FATAL'),
      recordsProcessed: 1,
      recordsCleaned: this.actions.some((a) => a.type === 'warning') ? 1 : 0,
      recordsInvalid: this.actions.some((a) => (a as any).severity === 'FATAL') ? 1 : 0,
      warnings: this.actions.filter((a) => a.type === 'warning').map((a) => ({
        recordId: a.recordId,
        field: a.field,
        message: a.message,
        originalValue: a.originalValue,
        fixedValue: a.fixedValue,
      })),
      errors: this.actions.filter((a) => a.type === 'error').map((a) => ({
        recordId: a.recordId,
        field: a.field,
        message: a.message,
        severity: (a as any).severity || 'ERROR',
      })),
    };

    return { record: cleaned, result };
  }

  /**
   * 批量清理患者记录
   * @param records 患者记录数组
   * @returns 清理后的记录数组和汇总结果
   */
  cleanBatch(records: PatientRecord[]): { records: PatientRecord[]; result: CleaningResult } {
    const result: CleaningResult = {
      success: true,
      recordsProcessed: records.length,
      recordsCleaned: 0,
      recordsInvalid: 0,
      warnings: [],
      errors: [],
    };

    const cleanedRecords: PatientRecord[] = [];

    for (const record of records) {
      const { record: cleaned, result: recordResult } = this.cleanPatientRecord(record);

      result.warnings.push(...recordResult.warnings);
      result.errors.push(...recordResult.errors);

      if (recordResult.recordsCleaned > 0) {
        result.recordsCleaned++;
      }
      if (recordResult.recordsInvalid > 0) {
        result.recordsInvalid++;
        if (this.config.missingValueStrategy === 'remove') {
          continue; // 移除无效记录
        }
      }

      cleanedRecords.push(cleaned);
    }

    if (result.recordsInvalid > 0) {
      result.success = this.config.missingValueStrategy !== 'remove';
    }

    return { records: cleanedRecords, result };
  }

  /**
   * 清理患者基本信息
   */
  private cleanPatientInfo(record: PatientRecord): PatientRecord {
    const cleaned = { ...record };

    if (this.config.stripWhitespace) {
      if (cleaned.patientInfo.name) {
        cleaned.patientInfo.name = cleaned.patientInfo.name.trim();
      }
      if (cleaned.patientInfo.contact) {
        cleaned.patientInfo.contact = cleaned.patientInfo.contact.trim();
      }
      if (cleaned.patientInfo.idCard) {
        cleaned.patientInfo.idCard = cleaned.patientInfo.idCard.trim();
      }
    }

    // 标准化性别值
    if (cleaned.patientInfo.gender) {
      const gender = cleaned.patientInfo.gender.toUpperCase();
      if (['MALE', 'FEMALE', 'UNKNOWN'].includes(gender)) {
        cleaned.patientInfo.gender = gender as 'MALE' | 'FEMALE' | 'UNKNOWN';
      } else if (cleaned.patientInfo.gender === 'M' as any) {
        cleaned.patientInfo.gender = 'MALE' as 'MALE' | 'FEMALE' | 'UNKNOWN';
      } else if (cleaned.patientInfo.gender === 'F' as any) {
        cleaned.patientInfo.gender = 'FEMALE' as 'MALE' | 'FEMALE' | 'UNKNOWN';
      }
    }

    // 年龄验证
    if (cleaned.patientInfo.age < 0 || cleaned.patientInfo.age > 150) {
      this.actions.push({
        type: 'warning',
        recordId: record.recordId,
        field: 'age',
        message: '年龄超出合理范围 (0-150)',
        originalValue: cleaned.patientInfo.age,
      });
      if (cleaned.patientInfo.age < 0) {
        cleaned.patientInfo.age = 0;
      }
    }

    return cleaned;
  }

  /**
   * 清理诊断信息
   */
  private cleanDiagnoses(record: PatientRecord): PatientRecord {
    const cleaned = { ...record };
    const cleanedDiagnoses: Diagnosis[] = [];

    for (const diag of cleaned.inHospitalDiags) {
      const cleanedDiag = this.cleanDiagnosis(diag);
      if (cleanedDiag) {
        cleanedDiagnoses.push(cleanedDiag);
      }
    }

    cleaned.inHospitalDiags = cleanedDiagnoses;

    // 清理最终诊断
    const cleanedFinalDiags: Diagnosis[] = [];
    for (const diag of cleaned.finalDiags) {
      const cleanedDiag = this.cleanDiagnosis(diag);
      if (cleanedDiag) {
        cleanedFinalDiags.push(cleanedDiag);
      }
    }
    cleaned.finalDiags = cleanedFinalDiags;

    // 清理入院诊断
    if (cleaned.admitDiag) {
      cleaned.admitDiag = this.cleanDiagnosis(cleaned.admitDiag) ?? undefined;
    }

    // 清理出院诊断
    if (cleaned.dischargeDiag) {
      cleaned.dischargeDiag = this.cleanDiagnosis(cleaned.dischargeDiag) ?? undefined;
    }

    // 按时间排序诊断（如果配置）
    if (this.config.forceSortedTimestamps) {
      const allDiags = [...cleaned.inHospitalDiags, ...cleaned.finalDiags];
      if (cleaned.admitDiag) allDiags.push(cleaned.admitDiag);
      if (cleaned.dischargeDiag) allDiags.push(cleaned.dischargeDiag);

      allDiags.sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());

      // 重新分配到不同列表
      cleaned.inHospitalDiags = allDiags.filter((d) => d.type === 'IN_HOSPITAL');
      cleaned.finalDiags = allDiags.filter((d) => d.type === 'FINAL');
      const admitDiag = allDiags.find((d) => d.type === 'ADMISSION');
      if (admitDiag) cleaned.admitDiag = admitDiag;
      const dischargeDiag = allDiags.find((d) => d.type === 'DISCHARGE');
      if (dischargeDiag) cleaned.dischargeDiag = dischargeDiag;
    }

    return cleaned;
  }

  /**
   * 清理单个诊断记录
   */
  private cleanDiagnosis(diagnosis: Diagnosis): Diagnosis | null {
    const cleaned = { ...diagnosis };

    // 清理代码和名称
    if (this.config.stripWhitespace) {
      cleaned.code = cleaned.code?.trim() || '';
      cleaned.name = cleaned.name.trim();
    }

    // 标准化诊断类型
    if (cleaned.type) {
      const type = cleaned.type.toUpperCase();
      if (['ADMISSION', 'IN_HOSPITAL', 'DISCHARGE', 'FINAL'].includes(type)) {
        cleaned.type = type as DiagnosisType;
      }
    }

    // 清理时间戳
    if (cleaned.time) {
      cleaned.time = this.normalizeTimestamp(cleaned.time);
    }

    return cleaned;
  }

  /**
   * 清理手术信息
   */
  private cleanProcedures(record: PatientRecord): PatientRecord {
    const cleaned = { ...record };
    const cleanedProcedures: Procedure[] = [];

    for (const proc of cleaned.procedures) {
      const cleanedProc = this.cleanProcedure(proc);
      if (cleanedProc) {
        cleanedProcedures.push(cleanedProc);
      }
    }

    cleaned.procedures = cleanedProcedures;

    // 清理主手术
    if (cleaned.mainProcedure) {
      cleaned.mainProcedure = this.cleanProcedure(cleaned.mainProcedure) ?? undefined;
    }

    // 按时间排序手术
    if (this.config.forceSortedTimestamps) {
      const allProcs = [...cleanedProcedures];
      if (cleaned.mainProcedure) allProcs.push(cleaned.mainProcedure);

      allProcs.sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());

      cleaned.procedures = allProcs.filter((p) => !cleaned.mainProcedure || p.code !== cleaned.mainProcedure!.code);
      if (allProcs.length > 0) {
        cleaned.mainProcedure = allProcs[0];
      }
    }

    return cleaned;
  }

  /**
   * 清理单个手术记录
   */
  private cleanProcedure(procedure: Procedure): Procedure | null {
    const cleaned = { ...procedure };

    // 清理代码和名称
    if (this.config.stripWhitespace) {
      cleaned.code = cleaned.code?.trim() || '';
      cleaned.name = cleaned.name.trim();
      cleaned.surgeon = cleaned.surgeon?.trim() || '';
      if (cleaned.assistant) {
        cleaned.assistant = cleaned.assistant.trim();
      }
    }

    // 标准化手术类别
    if (cleaned.category) {
      const category = cleaned.category.toUpperCase();
      if (['SURGICAL', 'MINIMALLY_INVASIVE', 'OPERATING', 'OTHER'].includes(category)) {
        cleaned.category = category as ProcedureCategory;
      }
    }

    // 标准化麻醉方式
    if (cleaned.anesthesiaType) {
      const type = cleaned.anesthesiaType.toUpperCase();
      if (['LOCAL', 'SPINAL', 'GENERAL'].includes(type)) {
        cleaned.anesthesiaType = type as 'LOCAL' | 'SPINAL' | 'GENERAL' | '其他';
      }
    }

    // 清理时间戳
    if (cleaned.time) {
      cleaned.time = this.normalizeTimestamp(cleaned.time);
    }

    // 手术时长验证
    if (cleaned.duration !== undefined && cleaned.duration < 0) {
      cleaned.duration = 0;
    }

    return cleaned;
  }

  /**
   * 清理费用明细
   */
  private cleanChargeItems(record: PatientRecord): PatientRecord {
    const cleaned = { ...record };
    const cleanedChargeItems: ChargeItem[] = [];

    for (const item of cleaned.chargeItems) {
      const cleanedItem = this.cleanChargeItem(item);
      if (cleanedItem) {
        cleanedChargeItems.push(cleanedItem);
      }
    }

    cleaned.chargeItems = cleanedChargeItems;

    // 重新计算总费用
    cleaned.totalCharges = cleanedChargeItems.reduce((sum, item) => sum + item.totalCost, 0);

    // 按时间排序费用
    if (this.config.forceSortedTimestamps) {
      cleaned.chargeItems.sort((a, b) => new Date(a.chargeTime).getTime() - new Date(b.chargeTime).getTime());
    }

    // 验证费用范围
    if (this.config.validateChargeRanges) {
      for (let i = 0; i < cleaned.chargeItems.length; i++) {
        const item = cleaned.chargeItems[i];
        if (item.unitPrice < 0) {
          this.actions.push({
            type: 'warning',
            recordId: record.recordId,
            field: 'chargeItems[].unitPrice',
            message: '单价为负数，已修正为0',
            originalValue: item.unitPrice,
            fixedValue: 0,
          });
          item.unitPrice = 0;
        }
        if (item.quantity < 0) {
          this.actions.push({
            type: 'warning',
            recordId: record.recordId,
            field: 'chargeItems[].quantity',
            message: '数量为负数，已修正为0',
            originalValue: item.quantity,
            fixedValue: 0,
          });
          item.quantity = 0;
        }
        if (item.totalCost < 0) {
          this.actions.push({
            type: 'warning',
            recordId: record.recordId,
            field: 'chargeItems[].totalCost',
            message: '总价为负数，已修正为0',
            originalValue: item.totalCost,
            fixedValue: 0,
          });
          item.totalCost = 0;
        }
      }
    }

    return cleaned;
  }

  /**
   * 清理单个费用明细
   */
  private cleanChargeItem(charge: ChargeItem): ChargeItem | null {
    const cleaned = { ...charge };

    // 清理项目名称
    if (this.config.stripWhitespace) {
      cleaned.itemName = cleaned.itemName.trim();
      cleaned.operator = cleaned.operator?.trim() || '';
    }

    // 标准化费用类别
    if (cleaned.category) {
      const category = cleaned.category.toUpperCase();
      if (['CHECKUP', 'TREATMENT', 'MEDICINE', 'MATERIAL', 'ROOM', 'NURSING', 'OTHER'].includes(category)) {
        cleaned.category = category as ChargeCategory;
      }
    }

    // 标准化科室
    if (cleaned.dept) {
      const dept = cleaned.dept.toUpperCase();
      if (['INTERNAL', 'SURGERY', 'ICU', 'EMERGENCY', 'OBSTRICS', 'PEDIATRICS', 'OTHER'].includes(dept)) {
        cleaned.dept = dept as DepartmentType;
      }
    }

    // 清理时间戳
    if (cleaned.chargeTime) {
      cleaned.chargeTime = this.normalizeTimestamp(cleaned.chargeTime);
    }

    // 费用值验证
    if (cleaned.unitPrice < 0) cleaned.unitPrice = 0;
    if (cleaned.quantity < 0) cleaned.quantity = 0;
    if (cleaned.totalCost < 0) cleaned.totalCost = 0;

    return cleaned;
  }

  /**
   * 清理生命体征记录
   */
  private cleanVitalSigns(record: PatientRecord): PatientRecord {
    const cleaned = { ...record };
    const cleanedVitalSigns: VitalSignRecord[] = [];

    for (const sign of cleaned.vitalSigns) {
      const cleanedSign = this.cleanVitalSign(sign);
      if (cleanedSign) {
        cleanedVitalSigns.push(cleanedSign);
      }
    }

    cleaned.vitalSigns = cleanedVitalSigns;

    // 按时间排序生命体征
    if (this.config.forceSortedTimestamps) {
      cleaned.vitalSigns.sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());
    }

    return cleaned;
  }

  /**
   * 清理单个生命体征记录
   */
  private cleanVitalSign(vitalSign: VitalSignRecord): VitalSignRecord | null {
    const cleaned = { ...vitalSign };

    // 清理时间戳
    if (cleaned.time) {
      cleaned.time = this.normalizeTimestamp(cleaned.time);
    }

    // 生命体征值验证
    if (cleaned.bodyTemperature !== undefined) {
      if (cleaned.bodyTemperature < 30 || cleaned.bodyTemperature > 45) {
        this.actions.push({
          type: 'warning',
          recordId: vitalSign.time,
          field: 'vitalSigns.bodyTemperature',
          message: '体温超出正常范围 (35-45°C)',
          originalValue: cleaned.bodyTemperature,
        });
      }
    }

    if (cleaned.systolicPressure !== undefined) {
      if (cleaned.systolicPressure < 50 || cleaned.systolicPressure > 300) {
        this.actions.push({
          type: 'warning',
          recordId: vitalSign.time,
          field: 'vitalSigns.systolicPressure',
          message: '收缩压超出正常范围 (90-200 mmHg)',
          originalValue: cleaned.systolicPressure,
        });
      }
    }

    if (cleaned.diastolicPressure !== undefined) {
      if (cleaned.diastolicPressure < 30 || cleaned.diastolicPressure > 200) {
        this.actions.push({
          type: 'warning',
          recordId: vitalSign.time,
          field: 'vitalSigns.diastolicPressure',
          message: '舒张压超出正常范围 (60-120 mmHg)',
          originalValue: cleaned.diastolicPressure,
        });
      }
    }

    if (cleaned.heartRate !== undefined) {
      if (cleaned.heartRate < 30 || cleaned.heartRate > 220) {
        this.actions.push({
          type: 'warning',
          recordId: vitalSign.time,
          field: 'vitalSigns.heartRate',
          message: '心率超出正常范围 (50-150 bpm)',
          originalValue: cleaned.heartRate,
        });
      }
    }

    return cleaned;
  }

  /**
   * 清理时间戳
   */
  private cleanTimestamps(record: PatientRecord): PatientRecord {
    const cleaned = { ...record };

    // 标准化时间戳格式
    if (cleaned.admissionTime) {
      cleaned.admissionTime = this.normalizeTimestamp(cleaned.admissionTime);
    }

    if (cleaned.dischargeTime) {
      cleaned.dischargeTime = this.normalizeTimestamp(cleaned.dischargeTime);
    }

    // 验证时间顺序
    if (cleaned.admissionTime && cleaned.dischargeTime) {
      const admissionDate = new Date(cleaned.admissionTime);
      const dischargeDate = new Date(cleaned.dischargeTime);

      if (admissionDate > dischargeDate) {
        this.actions.push({
          type: 'error',
          recordId: record.recordId,
          field: 'admissionTime, dischargeTime',
          message: '入院时间晚于出院时间',
          severity: 'FATAL',
        });
      }
    }

    // 更新住院天数
    if (cleaned.admissionTime && cleaned.dischargeTime) {
      const admissionDate = new Date(cleaned.admissionTime);
      const dischargeDate = new Date(cleaned.dischargeTime);
      const diffTime = dischargeDate.getTime() - admissionDate.getTime();
      cleaned.hospitalStayDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    }

    return cleaned;
  }

  /**
   * 标准化时间戳格式
   * 支持多种日期格式并转换为 ISO 8601 格式
   */
  private normalizeTimestamp(timestamp: string): string {
    // 如果已经是 ISO 格式，直接返回
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(timestamp)) {
      return timestamp;
    }

    // 尝试解析 various formats
    const date = this.parseTimestamp(timestamp);

    if (date && !isNaN(date.getTime())) {
      return date.toISOString();
    }

    // 如果解析失败，返回当前时间（作为默认值）
    return new Date().toISOString();
  }

  /**
   * 解析各种时间格式
   */
  private parseTimestamp(timestamp: string): Date | null {
    // 尝试直接解析
    const directDate = new Date(timestamp);
    if (!isNaN(directDate.getTime())) {
      return directDate;
    }

    // 尝试常见格式
    const formats = [
      'YYYY-MM-DD',
      'YYYY/MM/DD',
      'DD-MM-YYYY',
      'DD/MM/YYYY',
      'YYYY-MM-DD HH:mm',
      'YYYY-MM-DD HH:mm:ss',
      'YYYY/MM/DD HH:mm:ss',
    ];

    for (const format of formats) {
      const parsed = this.tryParseFormat(timestamp, format);
      if (parsed) return parsed;
    }

    return null;
  }

  /**
   * 尝试按指定格式解析时间
   */
  private tryParseFormat(timestamp: string, format: string): Date | null {
    // 简单的格式匹配
    const regex = format
      .replace('YYYY', '(\\d{4})')
      .replace('MM', '(\\d{1,2})')
      .replace('DD', '(\\d{1,2})')
      .replace('HH', '(\\d{1,2})')
      .replace('mm', '(\\d{1,2})')
      .replace('ss', '(\\d{1,2})');

    const match = timestamp.match(new RegExp(regex));
    if (!match) return null;

    try {
      if (format.includes('HH')) {
        return new Date(
          parseInt(match[1]),
          parseInt(match[2]) - 1,
          parseInt(match[3]),
          parseInt(match[4]) || 0,
          parseInt(match[5]) || 0,
          parseInt(match[6]) || 0
        );
      }
      return new Date(parseInt(match[1]), parseInt(match[2]) - 1, parseInt(match[3]));
    } catch {
      return null;
    }
  }

  /**
   * 验证清理后的记录
   */
  private validateCleanedRecord(record: PatientRecord): CleaningError[] {
    const errors: CleaningError[] = [];

    // 必填字段检查
    if (!record.recordId) {
      errors.push({
        recordId: 'unknown',
        field: 'recordId',
        message: '缺少必需字段 recordId',
        severity: 'FATAL',
      });
    }

    if (!record.patientInfo.patientId) {
      errors.push({
        recordId: record.recordId,
        field: 'patientInfo.patientId',
        message: '缺少必需字段 patientId',
        severity: 'ERROR',
      });
    }

    if (!record.admissionTime) {
      errors.push({
        recordId: record.recordId,
        field: 'admissionTime',
        message: '缺少必需字段 admissionTime',
        severity: 'FATAL',
      });
    }

    // 时间一致性检查
    if (record.admissionTime && record.dischargeTime) {
      const admissionDate = new Date(record.admissionTime);
      const dischargeDate = new Date(record.dischargeTime);

      if (admissionDate > dischargeDate) {
        errors.push({
          recordId: record.recordId,
          field: 'timeRange',
          message: '入院时间晚于出院时间',
          severity: 'FATAL',
        });
      }
    }

    // 费用一致性检查
    const calculatedCharges = record.chargeItems.reduce((sum, item) => sum + item.totalCost, 0);
    if (Math.abs(calculatedCharges - record.totalCharges) > 0.01 && record.chargeItems.length > 0) {
      errors.push({
        recordId: record.recordId,
        field: 'totalCharges',
        message: '总费用与明细不一致',
        severity: 'WARNING',
      });
    }

    return errors;
  }

  /**
   * 处理缺失值
   */
  private handleMissingValues<T extends { [key: string]: any }>(
    data: T,
    field: string,
    recordId: string
  ): T {
    if (this.config.missingValueStrategy === 'remove') {
      // 删除包含缺失值的记录在更高层处理
      return data;
    }

    if (this.config.missingValueStrategy === 'fill' && this.config.fillValue !== undefined) {
      // 填充缺失值
      const fieldKey = field as keyof T;
      if (data[fieldKey] === undefined || data[fieldKey] === null) {
        (data as any)[fieldKey] = this.config.fillValue;
        this.actions.push({
          type: 'warning',
          recordId,
          field,
          message: `填充缺失值: ${String(this.config.fillValue)}`,
          originalValue: (data as any)[field],
          fixedValue: this.config.fillValue,
        });
      }
    }

    return data;
  }
}

/**
 * 数据预处理器
 */
export class DataPreprocessor {
  /**
   * 识别并转换数据格式
   * @param data 原始数据
   * @returns 转换后的数据
   */
  static detectAndConvert(data: any): PatientRecord[] {
    // 检测数据格式
    if (Array.isArray(data)) {
      return this.convertArray(data);
    }

    if (data.records && Array.isArray(data.records)) {
      return this.convertArray(data.records);
    }

    if (data.patientInfo || data.admissionTime) {
      return [data] as PatientRecord[];
    }

    return [];
  }

  /**
   * 转换数组格式数据
   */
  private static convertArray(data: any[]): PatientRecord[] {
    return data.map((item) => {
      // 简单的扁平化转换
      if (item.patient_id && !item.patientInfo) {
        return {
          patientInfo: {
            patientId: String(item.patient_id || ''),
            name: String(item.patient_name || ''),
            gender:
              (item.gender as 'MALE' | 'FEMALE' | 'UNKNOWN') || 'UNKNOWN',
            age: parseInt(item.age, 10) || 0,
            ageUnit: 'YEAR',
            idCard: String(item.id_card || ''),
            contact: String(item.contact || ''),
          },
          admissionTime: item.admission_time || new Date().toISOString(),
          dischargeTime: item.discharge_time || new Date().toISOString(),
          hospitalStayDays: parseInt(item.hospital_stay_days, 10) || 1,
          mainDept: (item.main_dept as DepartmentType) || 'OTHER',
          admitDept: (item.admit_dept as DepartmentType) || 'OTHER',
          dischargeDept: (item.discharge_dept as DepartmentType) || 'OTHER',
          admissionType: (item.admission_type as any) || 'ELECTIVE',
          dischargeStatus: (item.discharge_status as any) || 'CURED',
          recordId: item.record_id || '',
          createdAt: item.created_at || new Date().toISOString(),
          updatedAt: item.updated_at || new Date().toISOString(),
          admitDiag: item.admit_diagnosis
            ? this.parseDiagnosis(item.admit_diagnosis)
            : undefined,
          dischargeDiag: item.discharge_diagnosis
            ? this.parseDiagnosis(item.discharge_diagnosis)
            : undefined,
          inHospitalDiags: this.parseDiagnoses(item.in_hospital_diagnoses),
          finalDiags: this.parseDiagnoses(item.final_diagnoses),
          procedures: this.parseProcedures(item.procedures),
          mainProcedure: item.main_procedure ? this.parseProcedure(item.main_procedure) : undefined,
          totalCharges: parseFloat(item.total_charges) || 0,
          chargeItems: this.parseChargeItems(item.charge_items),
          vitalSigns: this.parseVitalSigns(item.vital_signs),
        };
      }
      return item;
    }) as PatientRecord[];
  }

  /**
   * 解析诊断字符串（格式：code:name）
   */
  private static parseDiagnosis(str: string): Diagnosis | undefined {
    if (!str) return undefined;
    const [code, ...nameParts] = str.split(':');
    return {
      code: code?.trim() || '',
      name: nameParts.join(':').trim() || '',
      time: new Date().toISOString(),
      type: DiagnosisType.ADMISSION,
      isMain: false,
    };
  }

  /**
   * 解析诊断列表
   */
  private static parseDiagnoses(data: string | Diagnosis[] | undefined): Diagnosis[] {
    if (!data) return [];
    if (Array.isArray(data)) return data;

    // 从字符串解析
    return data
      .split('|')
      .map((d) => this.parseDiagnosis(d.trim()))
      .filter((d): d is Diagnosis => !!d);
  }

  /**
   * 解析手术字符串
   */
  private static parseProcedure(str: string): Procedure | undefined {
    if (!str) return undefined;
    const [code, ...nameParts] = str.split(':');
    return {
      code: code?.trim() || '',
      name: nameParts.join(':').trim() || '',
      time: new Date().toISOString(),
      category: ProcedureCategory.SURGICAL,
      dept: DepartmentType.SURGERY,
      surgeon: '',
      isEmergency: false,
    };
  }

  /**
   * 解析手术列表
   */
  private static parseProcedures(data: string | Procedure[] | undefined): Procedure[] {
    if (!data) return [];
    if (Array.isArray(data)) return data;

    return data
      .split('|')
      .map((p) => this.parseProcedure(p.trim()))
      .filter((p): p is Procedure => !!p);
  }

  /**
   * 解析费用字符串（格式：name:cost）
   */
  private static parseChargeItems(data: string | ChargeItem[] | undefined): ChargeItem[] {
    if (!data) return [];
    if (Array.isArray(data)) return data;

    return data
      .split('|')
      .map((c) => {
        const [name, costStr] = c.split(':');
        return {
          itemId: '',
          itemCode: '',
          itemName: name?.trim() || '',
          category: ChargeCategory.OTHER,
          unitPrice: 0,
          quantity: 1,
          totalCost: parseFloat(costStr) || 0,
          chargeTime: new Date().toISOString(),
          dept: DepartmentType.OTHER,
          operator: '',
          isDruggable: false,
        };
      })
      .filter((c) => c.itemName);
  }

  /**
   * 解析生命体征字符串（格式：temp:x,sbp:x,dbp:x,hr:x）
   */
  private static parseVitalSigns(data: string | VitalSignRecord[] | undefined): VitalSignRecord[] {
    if (!data) return [];
    if (Array.isArray(data)) return data;

    // 从字符串解析
    return [
      {
        time: new Date().toISOString(),
        bodyTemperature: parseFloat(data.split('temp:')[1]?.split(',')[0]),
        systolicPressure: parseFloat(data.split('sbp:')[1]?.split(',')[0]),
        diastolicPressure: parseFloat(data.split('dbp:')[1]?.split(',')[0]),
        heartRate: parseFloat(data.split('hr:')[1]?.split(',')[0]),
      },
    ].filter((v) => Object.values(v).some((val) => typeof val === 'number'));
  }
}

/**
 * 统一清理和预处理接口
 */
export class DataCleanerFactory {
  /**
   * 创建数据清理器
   */
  static createCleaner(config?: CleanerConfig): DataCleaner {
    return new DataCleaner(config);
  }

  /**
   * 创建默认预处理器
   */
  static createPreprocessor(): DataPreprocessor {
    return new DataPreprocessor();
  }

  /**
   * 一键清理流程
   * @param records 原始数据
   * @param config 配置
   * @returns 清理结果
   */
  static cleanAll(
    records: any[],
    config?: CleanerConfig
  ): { records: PatientRecord[]; result: CleaningResult } {
    const preprocessor = this.createPreprocessor();
    const cleanedData = DataPreprocessor.detectAndConvert(records);

    const cleaner = this.createCleaner(config);
    return cleaner.cleanBatch(cleanedData);
  }
}

// 导出默认实例
export const defaultCleaner = new DataCleaner();
export const defaultPreprocessor = new DataPreprocessor();
