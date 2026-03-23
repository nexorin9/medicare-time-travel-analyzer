/**
 * 医保结算时间旅行分析器 - 数据持久化模块
 * 提供 JSON 和 CSV 格式的数据导入导出功能
 */

import fs from 'fs';
import path from 'path';

import {
  PatientRecord,
  ExportedData,
  AnalysisResult,
  VitalSignRecord,
  ChargeItem,
  Diagnosis,
  Procedure,
} from '../core/models';

/**
 * 数据持久化格式版本
 */
export const DATA_VERSION = '1.0.0';

/**
 * 文件路径验证工具
 */
export class PathValidator {
  /**
   * 验证文件路径是否存在
   */
  static fileExists(filePath: string): boolean {
    return fs.existsSync(filePath);
  }

  /**
   * 验证目录是否存在，不存在则创建
   */
  static ensureDirectoryExists(dirPath: string): boolean {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
      return true;
    }
    return false;
  }

  /**
   * 验证文件扩展名
   */
  static validateExtension(filePath: string, allowedExtensions: string[]): boolean {
    const ext = path.extname(filePath).toLowerCase();
    return allowedExtensions.includes(ext);
  }

  /**
   * 清理文件名（移除非法字符）
   */
  static sanitizeFilename(filename: string): string {
    return filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  }
}

/**
 * JSON 格式数据处理器
 */
export class JSONHandler {
  /**
   * 保存患者数据为 JSON 格式
   * @param patients 患者记录数组
   * @param outputPath 输出文件路径
   * @param metadata 元数据
   */
  static savePatients(
    patients: PatientRecord[],
    outputPath: string,
    metadata?: Record<string, any>
  ): string {
    const exportedData: ExportedData = {
      version: DATA_VERSION,
      exportedAt: new Date().toISOString(),
      records: patients,
      metadata: {
        ...metadata,
        patientCount: patients.length,
        source: 'medicare-time-travel-analyzer',
      },
    };

    const jsonContent = JSON.stringify(exportedData, null, 2);
    fs.writeFileSync(outputPath, jsonContent, 'utf-8');

    return outputPath;
  }

  /**
   * 从 JSON 文件加载患者数据
   * @param filePath 输入文件路径
   */
  static loadPatients(filePath: string): ExportedData {
    if (!PathValidator.fileExists(filePath)) {
      throw new Error(`文件不存在: ${filePath}`);
    }

    const content = fs.readFileSync(filePath, 'utf-8');
    const data: ExportedData = JSON.parse(content);

    // 验证版本
    if (data.version !== DATA_VERSION) {
      console.warn(`警告: 数据版本 (${data.version}) 与当前版本 (${DATA_VERSION}) 不匹配`);
    }

    return data;
  }

  /**
   * 保存分析结果为 JSON 格式
   * @param result 分析结果
   * @param outputPath 输出文件路径
   */
  static saveAnalysisResult(
    result: AnalysisResult,
    outputPath: string
  ): string {
    const jsonContent = JSON.stringify(result, null, 2);
    fs.writeFileSync(outputPath, jsonContent, 'utf-8');

    return outputPath;
  }

  /**
   * 从 JSON 文件加载分析结果
   * @param filePath 输入文件路径
   */
  static loadAnalysisResult(filePath: string): AnalysisResult {
    if (!PathValidator.fileExists(filePath)) {
      throw new Error(`文件不存在: ${filePath}`);
    }

    const content = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(content);
  }

  /**
   * 批量保存多个患者数据到单独的文件
   * @param patients 患者记录数组
   * @param outputDir 输出目录
   * @param prefix 文件名前缀
   */
  static savePatientsIndividually(
    patients: PatientRecord[],
    outputDir: string,
    prefix: string = 'patient'
  ): string[] {
    PathValidator.ensureDirectoryExists(outputDir);

    const savedFiles: string[] = [];

    patients.forEach((patient, index) => {
      const filename = `${prefix}_${(index + 1).toString().padStart(4, '0')}.json`;
      const filePath = path.join(outputDir, filename);
      this.savePatients([patient], filePath, {
        individualFile: true,
        index: index + 1,
      });
      savedFiles.push(filePath);
    });

    return savedFiles;
  }
}

/**
 * CSV 格式数据处理器
 * 将复杂对象扁平化后导出为 CSV
 */
export class CSVHandler {
  /**
   * 扁平化患者记录为 CSV 兼容格式
   */
  static flattenPatient(patient: PatientRecord): Record<string, any> {
    const flattenVitalSigns = (signs: VitalSignRecord[]): string => {
      if (signs.length === 0) return '';
      const latest = signs[signs.length - 1];
      return `temp:${latest.bodyTemperature},sbp:${latest.systolicPressure},dbp:${latest.diastolicPressure},hr:${latest.heartRate}`;
    };

    const flattenDiagnoses = (diags: Diagnosis[]): string => {
      return diags.map((d) => `${d.code}:${d.name}`).join('|');
    };

    const flattenProcedures = (procedures: Procedure[]): string => {
      return procedures.map((p) => `${p.code}:${p.name}`).join('|');
    };

    const flattenChargeItems = (charges: ChargeItem[]): string => {
      return charges.map((c) => `${c.itemName}:${c.totalCost}`).join('|');
    };

    return {
      // 患者基本信息
      patient_id: patient.patientInfo.patientId,
      patient_name: patient.patientInfo.name,
      gender: patient.patientInfo.gender,
      age: patient.patientInfo.age,
      admission_time: patient.admissionTime,
      discharge_time: patient.dischargeTime,
      hospital_stay_days: patient.hospitalStayDays,
      main_dept: patient.mainDept,
      admit_dept: patient.admitDept,
      discharge_dept: patient.dischargeDept,
      admission_type: patient.admissionType,
      discharge_status: patient.dischargeStatus,

      // 诊断信息
      admit_diagnosis: patient.admitDiag
        ? `${patient.admitDiag.code}:${patient.admitDiag.name}`
        : '',
      discharge_diagnosis: patient.dischargeDiag
        ? `${patient.dischargeDiag.code}:${patient.dischargeDiag.name}`
        : '',
      in_hospital_diagnoses: flattenDiagnoses(patient.inHospitalDiags),
      final_diagnoses: flattenDiagnoses(patient.finalDiags),

      // 手术信息
      main_procedure: patient.mainProcedure
        ? `${patient.mainProcedure.code}:${patient.mainProcedure.name}`
        : '',
      procedures: flattenProcedures(patient.procedures),

      // 费用信息
      total_charges: patient.totalCharges,
      charge_items: flattenChargeItems(patient.chargeItems),

      // 生命体征（最近一次）
      vital_signs: flattenVitalSigns(patient.vitalSigns),

      // 元数据
      record_id: patient.recordId,
      created_at: patient.createdAt,
      updated_at: patient.updatedAt,
    };
  }

  /**
   * 将患者数据导出为 CSV 格式
   * @param patients 患者记录数组
   * @param outputPath 输出文件路径
   */
  static exportPatients(
    patients: PatientRecord[],
    outputPath: string
  ): string {
    const flattened = patients.map((p) => this.flattenPatient(p));

    // 使用简单的 CSV 生成
    const headers = Object.keys(flattened[0] || {});
    const headerRow = headers.join(',');
    const dataRows = flattened.map((row) =>
      headers.map((key) => this.escapeCsvValue(String(row[key] ?? ''))).join(',')
    );

    const csvContent = [headerRow, ...dataRows].join('\n');
    fs.writeFileSync(outputPath, csvContent, 'utf-8');

    return outputPath;
  }

  /**
   * 转义 CSV 值
   */
  private static escapeCsvValue(value: string): string {
    if (value.includes(',') || value.includes('"') || value.includes('\n')) {
      return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
  }

  /**
   * 从 CSV 文件导入患者数据（仅读取扁平化数据）
   * 注意：由于 CSV 的限制，复杂嵌套数据可能无法完整恢复
   * @param filePath 输入文件路径
   */
  static importPatients(filePath: string): PatientRecord[] {
    if (!PathValidator.fileExists(filePath)) {
      throw new Error(`文件不存在: ${filePath}`);
    }

    const content = fs.readFileSync(filePath, 'utf-8');

    // 简单的 CSV 解析（支持引号和逗号）
    const records = this.simpleCsvParse(content);

    // 转换为患者记录（简化版）
    return records.map((row: Record<string, string>) => this.parseFlattenedRow(row));
  }

  /**
   * 简单的 CSV 解析器（无需额外依赖）
   */
  private static simpleCsvParse(csvContent: string): Record<string, string>[] {
    const lines = csvContent.split('\n').filter((line) => line.trim() !== '');
    if (lines.length < 2) return [];

    // 解析表头
    const headers = this.parseCsvLine(lines[0]);

    // 解析数据行
    const records: Record<string, string>[] = [];
    for (let i = 1; i < lines.length; i++) {
      const values = this.parseCsvLine(lines[i]);
      if (values.length === headers.length) {
        const row: Record<string, string> = {};
        headers.forEach((header, index) => {
          row[header] = values[index] ?? '';
        });
        records.push(row);
      }
    }

    return records;
  }

  /**
   * 解析单行 CSV
   */
  private static parseCsvLine(line: string): string[] {
    const values: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];

      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === ',' && !inQuotes) {
        values.push(current);
        current = '';
      } else {
        current += char;
      }
    }
    values.push(current);

    return values.map((v) => v.trim());
  }

  /**
   * 解析扁平化的 CSV 行
   */
  private static parseFlattenedRow(row: Record<string, string>): PatientRecord {
    return {
      patientInfo: {
        patientId: row.patient_id || '',
        name: row.patient_name || '',
        gender: (row.gender as 'MALE' | 'FEMALE' | 'UNKNOWN') || 'UNKNOWN',
        age: parseInt(row.age, 10) || 0,
        ageUnit: 'YEAR',
        idCard: '',
        contact: '',
      },
      admissionTime: row.admission_time || new Date().toISOString(),
      dischargeTime: row.discharge_time || new Date().toISOString(),
      hospitalStayDays: parseInt(row.hospital_stay_days, 10) || 1,
      mainDept: (row.main_dept as any) || 'OTHER',
      admitDept: (row.admit_dept as any) || 'OTHER',
      dischargeDept: (row.discharge_dept as any) || 'OTHER',
      admissionType: (row.admission_type as any) || 'ELECTIVE',
      dischargeStatus: (row.discharge_status as any) || 'CURED',
      recordId: row.record_id || '',
      createdAt: row.created_at || new Date().toISOString(),
      updatedAt: row.updated_at || new Date().toISOString(),
      // 其他字段设为空/默认值
      admitDiag: undefined,
      dischargeDiag: undefined,
      inHospitalDiags: [],
      finalDiags: [],
      procedures: [],
      mainProcedure: undefined,
      totalCharges: parseFloat(row.total_charges) || 0,
      chargeItems: [],
      vitalSigns: [],
    };
  }

  /**
   * 导出分析结果为 CSV 格式
   * @param results 分析结果数组
   * @param outputPath 输出文件路径
   */
  static exportAnalysisResults(
    results: { patientId: string; riskLevel: string; riskScore: number }[],
    outputPath: string
  ): string {
    const headers = ['patient_id', 'risk_level', 'risk_score'];
    const rows = results.map((r) =>
      [r.patientId, r.riskLevel, r.riskScore].map((v) => `"${v}"`).join(',')
    );

    const csvContent = [headers.join(','), ...rows].join('\n');
    fs.writeFileSync(outputPath, csvContent, 'utf-8');

    return outputPath;
  }
}

/**
 * 批量数据处理器
 * 处理大量数据的导入导出
 */
export class BatchProcessor {
  /**
   * 分批保存患者数据
   * @param patients 患者记录数组
   * @param outputDir 输出目录
   * @param batchSize 每批数量
   * @param format 输出格式
   */
  static saveInBatches(
    patients: PatientRecord[],
    outputDir: string,
    batchSize: number = 100,
    format: 'json' | 'csv' = 'json'
  ): string[] {
    PathValidator.ensureDirectoryExists(outputDir);

    const totalBatches = Math.ceil(patients.length / batchSize);
    const savedFiles: string[] = [];

    for (let i = 0; i < totalBatches; i++) {
      const start = i * batchSize;
      const end = Math.min(start + batchSize, patients.length);
      const batch = patients.slice(start, end);

      const filename = `batch_${(i + 1).toString().padStart(3, '0')}`;
      const filePath = path.join(outputDir, filename);

      if (format === 'json') {
        const output = `${filePath}.json`;
        JSONHandler.savePatients(batch, output, { batch: i + 1, totalBatches });
        savedFiles.push(output);
      } else {
        const output = `${filePath}.csv`;
        CSVHandler.exportPatients(batch, output);
        savedFiles.push(output);
      }
    }

    return savedFiles;
  }

  /**
   * 分批加载患者数据
   * @param inputDir 输入目录
   */
  static loadFromBatches(inputDir: string): PatientRecord[] {
    if (!PathValidator.fileExists(inputDir)) {
      throw new Error(`目录不存在: ${inputDir}`);
    }

    const files = fs.readdirSync(inputDir).filter((f) => f.endsWith('.json'));

    if (files.length === 0) {
      throw new Error(`目录中没有找到 JSON 文件: ${inputDir}`);
    }

    const allPatients: PatientRecord[] = [];

    files.sort().forEach((file) => {
      const filePath = path.join(inputDir, file);
      const data = JSONHandler.loadPatients(filePath);
      allPatients.push(...data.records);
    });

    return allPatients;
  }
}

/**
 * 数据备份工具
 */
export class Backup {
  /**
   * 备份患者数据
   * @param patients 患者记录
   * @param backupDir 备份目录
   */
  static backupPatients(
    patients: PatientRecord[],
    backupDir: string = './data/backup'
  ): string {
    PathValidator.ensureDirectoryExists(backupDir);

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `backup_${timestamp}.json`;
    const outputPath = path.join(backupDir, filename);

    JSONHandler.savePatients(patients, outputPath, {
      backup: true,
      timestamp,
    });

    return outputPath;
  }

  /**
   * 恢复患者数据
   * @param backupPath 备份文件路径
   */
  static restorePatients(backupPath: string): PatientRecord[] {
    const data = JSONHandler.loadPatients(backupPath);
    return data.records;
  }

  /**
   * 列出所有备份
   * @param backupDir 备份目录
   */
  static listBackups(backupDir: string = './data/backup'): string[] {
    if (!PathValidator.fileExists(backupDir)) {
      return [];
    }

    return fs
      .readdirSync(backupDir)
      .filter((f) => f.startsWith('backup_') && f.endsWith('.json'));
  }

  /**
   * 删除旧备份（保留最近 N 个）
   * @param backupDir 备份目录
   * @param keepCount 保留数量
   */
  static cleanupOldBackups(
    backupDir: string = './data/backup',
    keepCount: number = 5
  ): void {
    const backups = this.listBackups(backupDir).sort().reverse();

    if (backups.length > keepCount) {
      const toDelete = backups.slice(keepCount);
      toDelete.forEach((file) => {
        const filePath = path.join(backupDir, file);
        fs.unlinkSync(filePath);
      });
    }
  }
}

/**
 * 数据验证工具
 */
export class DataValidator {
  /**
   * 验证患者数据完整性
   * @param patients 患者记录数组
   */
  static validatePatientIntegrity(
    patients: PatientRecord[]
  ): { isValid: boolean; errors: string[]; warnings: string[] } {
    const errors: string[] = [];
    const warnings: string[] = [];

    patients.forEach((patient, index) => {
      // 必填字段检查
      if (!patient.recordId) {
        errors.push(`患者 ${index + 1}: 缺少 recordId`);
      }
      if (!patient.patientInfo.patientId) {
        errors.push(`患者 ${index + 1}: 缺少 patientId`);
      }
      if (!patient.admissionTime) {
        errors.push(`患者 ${index + 1}: 缺少 admissionTime`);
      }
      if (!patient.dischargeTime) {
        errors.push(`患者 ${index + 1}: 缺少 dischargeTime`);
      }

      // 时间逻辑检查
      const admissionDate = new Date(patient.admissionTime);
      const dischargeDate = new Date(patient.dischargeTime);

      if (admissionDate > dischargeDate) {
        errors.push(
          `患者 ${index + 1}: 入院时间晚于出院时间 (${patient.admissionTime} > ${patient.dischargeTime})`
        );
      }

      // 费用检查
      const calculatedCharge = patient.chargeItems.reduce(
        (sum, item) => sum + item.totalCost,
        0
      );
      if (Math.abs(calculatedCharge - patient.totalCharges) > 0.01) {
        warnings.push(
          `患者 ${index + 1}: 费用不匹配 (明细总和: ${calculatedCharge}, 记录总费用: ${patient.totalCharges})`
        );
      }
    });

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * 验证导入文件格式
   * @param filePath 文件路径
   */
  static validateImportFile(filePath: string): { valid: boolean; format?: 'json' | 'csv' } {
    if (!PathValidator.fileExists(filePath)) {
      return { valid: false };
    }

    const ext = path.extname(filePath).toLowerCase();

    if (ext === '.json') {
      try {
        const content = fs.readFileSync(filePath, 'utf-8');
        JSON.parse(content);
        return { valid: true, format: 'json' };
      } catch {
        return { valid: false };
      }
    } else if (ext === '.csv') {
      return { valid: true, format: 'csv' };
    }

    return { valid: false };
  }
}

/**
 * 主导出接口
 */
export default {
  JSON: JSONHandler,
  CSV: CSVHandler,
  Batch: BatchProcessor,
  Backup,
  Validation: DataValidator,
  Path: PathValidator,
};
