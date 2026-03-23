/**
 * 数据模型验证测试
 * 验证核心数据模型的结构和类型
 */

import {
  PatientRecord,
  PatientBasicInfo,
  ChargeItem,
  Diagnosis,
  Procedure,
  SettlementRecord,
  VitalSignRecord,
  Rule,
  RuleResult,
  RuleCategory,
  RuleSeverity,
  RiskLevel,
  MockDataConfig,
  AnalysisResult,
  LLMAnalysisResult,
} from '@core/models';
import { DepartmentType, DiagnosisType, ChargeCategory, ProcedureCategory } from '@core/models';

describe('Data Models', () => {
  describe('PatientBasicInfo', () => {
    it('应该有正确的结构', () => {
      const info: PatientBasicInfo = {
        patientId: 'TEST_ID',
        name: '测试患者',
        gender: 'MALE' as const,
        age: 65,
        ageUnit: 'YEAR' as const,
        idCard: 'IDCARD_123456',
        contact: '13800138000',
      };

      expect(info.patientId).toBe('TEST_ID');
      expect(info.name).toBe('测试患者');
      expect(info.gender).toBe('MALE');
      expect(info.age).toBe(65);
    });
  });

  describe('PatientRecord', () => {
    it('应该有完整的结构', () => {
      const record: PatientRecord = {
        recordId: 'REC_001',
        patientInfo: {
          patientId: 'PAT_001',
          name: '测试患者',
          gender: 'MALE' as const,
          age: 65,
          ageUnit: 'YEAR' as const,
          idCard: 'IDCARD_123',
          contact: '13800138000',
        },
        admissionTime: '2025-01-01T00:00:00Z',
        dischargeTime: '2025-01-10T00:00:00Z',
        hospitalStayDays: 9,
        admitDiag: {
          code: 'I21.000',
          name: '急性心梗',
          time: '2025-01-01T00:00:00Z',
          type: DiagnosisType.ADMISSION,
          dept: DepartmentType.INTERNAL,
          severity: 'SEVERE' as const,
          isMain: true,
          confidence: 0.9,
        },
        dischargeDiag: {
          code: 'I21.000',
          name: '急性心梗',
          time: '2025-01-10T00:00:00Z',
          type: DiagnosisType.DISCHARGE,
          dept: DepartmentType.INTERNAL,
          severity: 'SEVERE' as const,
          isMain: true,
          confidence: 0.95,
        },
        inHospitalDiags: [],
        finalDiags: [],
        procedures: [],
        mainProcedure: undefined,
        totalCharges: 10000,
        chargeItems: [],
        mainDept: DepartmentType.INTERNAL,
        admitDept: DepartmentType.INTERNAL,
        dischargeDept: DepartmentType.INTERNAL,
        vitalSigns: [],
        admissionType: 'ELECTIVE' as const,
        dischargeStatus: 'CURED' as const,
        createdAt: '2025-01-01T00:00:00Z',
        updatedAt: '2025-01-10T00:00:00Z',
      };

      expect(record.recordId).toBe('REC_001');
      expect(record.hospitalStayDays).toBe(9);
      expect(record.totalCharges).toBe(10000);
    });
  });

  describe('ChargeItem', () => {
    it('应该有正确的费用结构', () => {
      const charge: ChargeItem = {
        itemId: 'ITEM_001',
        itemCode: 'CODE_001',
        itemName: '血常规检查',
        category: ChargeCategory.CHECKUP,
        unitPrice: 100,
        quantity: 1,
        totalCost: 100,
        chargeTime: '2025-01-02T00:00:00Z',
        dept: DepartmentType.INTERNAL,
        operator: 'STAFF_001',
        isDruggable: false,
        druggableRate: 0.8,
      };

      expect(charge.totalCost).toBe(100);
      expect(charge.isDruggable).toBe(false);
    });
  });

  describe('Diagnosis', () => {
    it('应该支持所有诊断类型', () => {
      const admissionDiag: Diagnosis = {
        code: 'J06.900',
        name: '上呼吸道感染',
        time: '2025-01-01T00:00:00Z',
        type: DiagnosisType.ADMISSION,
        dept: DepartmentType.INTERNAL,
        severity: 'MILD' as const,
        isMain: false,
        confidence: 0.8,
      };

      const dischargeDiag: Diagnosis = {
        code: 'I21.000',
        name: '心肌梗死',
        time: '2025-01-10T00:00:00Z',
        type: DiagnosisType.DISCHARGE,
        dept: DepartmentType.INTERNAL,
        severity: 'SEVERE' as const,
        isMain: true,
        confidence: 0.95,
      };

      expect(admissionDiag.type).toBe(DiagnosisType.ADMISSION);
      expect(dischargeDiag.type).toBe(DiagnosisType.DISCHARGE);
    });
  });

  describe('Procedure', () => {
    it('应该有正确的手术结构', () => {
      const procedure: Procedure = {
        code: '00.1000',
        name: '冠状动脉支架植入',
        time: '2025-01-02T00:00:00Z',
        category: ProcedureCategory.SURGICAL,
        dept: DepartmentType.SURGERY,
        surgeon: 'DR_001',
        assistant: 'DR_002',
        duration: 120,
        anesthesiaType: 'GENERAL' as const,
        isEmergency: false,
        outcome: 'SUCCESS' as const,
        confidence: 0.9,
      };

      expect(procedure.duration).toBe(120);
      expect(procedure.isEmergency).toBe(false);
    });
  });

  describe('SettlementRecord', () => {
    it('应该有正确的结算结构', () => {
      const settlement: SettlementRecord = {
        settlementId: 'SETTLEMENT_001',
        settlementTime: '2025-01-15T00:00:00Z',
        drgGroup: 'DRG-123',
        driWeight: 0.85,
        totalCost: 50000,
        medicareCost: 40000,
        patientPay: 10000,
        diagnosisCodes: ['I21.000'],
        procedureCodes: ['00.1000'],
        calculationMethod: 'DRG' as const,
        status: 'COMPLETED' as const,
      };

      expect(settlement.totalCost).toBe(50000);
      expect(settlement.calculationMethod).toBe('DRG');
    });
  });

  describe('VitalSignRecord', () => {
    it('应该支持所有生命体征字段', () => {
      const vitalSign: VitalSignRecord = {
        time: '2025-01-02T12:00:00Z',
        bodyTemperature: 36.5,
        systolicPressure: 120,
        diastolicPressure: 80,
        heartRate: 75,
        respiratoryRate: 18,
        oxygenSaturation: 98,
      };

      expect(vitalSign.bodyTemperature).toBe(36.5);
      expect(vitalSign.systolicPressure).toBe(120);
      expect(vitalSign.oxygenSaturation).toBe(98);
    });
  });

  describe('Rule', () => {
    it('应该有正确的规则结构', () => {
      const rule: Rule = {
        id: 'RULE_001',
        name: '费用倒挂检测',
        category: RuleCategory.COST_PATTERN,
        severity: RuleSeverity.HIGH,
        check: (patient) => ({
          passed: true,
          ruleId: 'RULE_001',
          message: '检查通过',
        }),
        description: '检测出院后高额费用',
      };

      expect(rule.id).toBe('RULE_001');
      expect(rule.category).toBe(RuleCategory.COST_PATTERN);
    });
  });

  describe('RuleResult', () => {
    it('应该有正确的规则结果结构', () => {
      const result: RuleResult = {
        passed: true,
        ruleId: 'RULE_001',
        message: '检查通过',
        riskLevel: RiskLevel.LOW,
        details: { key: 'value' },
        violations: [],
      };

      expect(result.passed).toBe(true);
      expect(result.riskLevel).toBe(RiskLevel.LOW);
    });
  });

  describe('MockDataConfig', () => {
    it('应该有正确的模拟数据配置结构', () => {
      const config: MockDataConfig = {
        patientCount: 100,
        normalRatio: 0.8,
        anomalyConfig: {
          costInversionRatio: 0.05,
          diagnosisPostponementRatio: 0.05,
          timeJumpRatio: 0.05,
          timestampErrorRatio: 0.05,
        },
        startDate: '2025-01-01T00:00:00Z',
        endDate: '2025-12-31T23:59:59Z',
        deptDistribution: {
          [DepartmentType.INTERNAL]: 0.3,
          [DepartmentType.SURGERY]: 0.25,
          [DepartmentType.ICU]: 0.1,
          [DepartmentType.EMERGENCY]: 0.1,
          [DepartmentType.OBSTRICS]: 0.1,
          [DepartmentType.PEDIATRICS]: 0.1,
          [DepartmentType.OTHER]: 0.05,
        },
        enableVitalSigns: true,
        enableProcedures: true,
        enableDetailedCharges: true,
      };

      expect(config.patientCount).toBe(100);
      expect(config.normalRatio).toBe(0.8);
    });
  });

  describe('AnalysisResult', () => {
    it('应该有正确的分析结果结构', () => {
      const result: AnalysisResult = {
        reportId: 'REPORT_001',
        analyzeTime: '2025-01-15T00:00:00Z',
        totalPatients: 100,
        summary: {
          totalRecords: 100,
          highRiskCount: 5,
          mediumRiskCount: 10,
          lowRiskCount: 85,
          validRecords: 95,
          invalidRecords: 5,
          highRiskPatients: ['PAT_001', 'PAT_002'],
        },
        patientResults: [],
        rulesTriggered: [],
      };

      expect(result.totalPatients).toBe(100);
      expect(result.summary.totalRecords).toBe(100);
    });
  });

  describe('LLMAnalysisResult', () => {
    it('应该有正确的LLM分析结果结构', () => {
      const result: LLMAnalysisResult = {
        analysisId: 'ANALYSIS_001',
        patientId: 'PAT_001',
        analysisTime: '2025-01-15T00:00:00Z',
        summary: '发现疑似费用倒挂行为',
        suspiciousPoints: [
          {
            category: 'COST_ANOMALY' as const,
            description: '出院后高额费用',
            severity: RiskLevel.HIGH,
            relatedFields: ['chargeItems'],
          },
        ],
        illicitPatterns: [
          {
            patternType: 'cost_inversion' as const,
            description: '出院后产生高额费用',
            evidence: ['item1', 'item2'],
            confidence: 0.85,
          },
        ],
        suggestions: ['核实出院后费用的合理性', '检查诊断与费用的匹配性'],
        riskScore: 75,
        riskLevel: RiskLevel.HIGH,
        confidence: 0.85,
      };

      expect(result.riskScore).toBe(75);
      expect(result.riskLevel).toBe(RiskLevel.HIGH);
      expect(result.suspiciousPoints.length).toBe(1);
    });
  });
});

describe('Data Models - TypeScript Type Checking', () => {
  it('应该正确处理可选字段', () => {
    // 测试可选字段的正确使用
    const record: PatientRecord = {
      recordId: 'REC_001',
      patientInfo: {
        patientId: 'PAT_001',
        name: '测试患者',
        gender: 'MALE' as const,
        age: 65,
        ageUnit: 'YEAR' as const,
        idCard: 'IDCARD_123',
        contact: '13800138000',
      },
      admissionTime: '2025-01-01T00:00:00Z',
      dischargeTime: '2025-01-10T00:00:00Z',
      hospitalStayDays: 9,
      admitDiag: {
        code: 'I21.000',
        name: '急性心梗',
        time: '2025-01-01T00:00:00Z',
        type: DiagnosisType.ADMISSION,
        dept: DepartmentType.INTERNAL,
        severity: 'SEVERE' as const,
        isMain: true,
        confidence: 0.9,
      },
      dischargeDiag: {
        code: 'I21.000',
        name: '急性心梗',
        time: '2025-01-10T00:00:00Z',
        type: DiagnosisType.DISCHARGE,
        dept: DepartmentType.INTERNAL,
        severity: 'SEVERE' as const,
        isMain: true,
        confidence: 0.95,
      },
      inHospitalDiags: [],
      finalDiags: [],
      procedures: [],
      mainProcedure: undefined,
      totalCharges: 10000,
      chargeItems: [],
      mainDept: DepartmentType.INTERNAL,
      admitDept: DepartmentType.INTERNAL,
      dischargeDept: DepartmentType.INTERNAL,
      vitalSigns: [],
      admissionType: 'ELECTIVE' as const,
      dischargeStatus: 'CURED' as const,
      createdAt: '2025-01-01T00:00:00Z',
      updatedAt: '2025-01-10T00:00:00Z',
    };

    // 验证可选字段可以是 undefined
    expect(record.mainProcedure).toBeUndefined();
    expect(record.inHospitalDiags).toBeDefined();
  });

  it('应该正确处理枚举类型', () => {
    const department: DepartmentType = DepartmentType.INTERNAL;
    const category: RuleCategory = RuleCategory.TIME_LOGIC;
    const severity: RuleSeverity = RuleSeverity.HIGH;
    const riskLevel: RiskLevel = RiskLevel.HIGH;

    expect(department).toBe('INTERNAL');
    expect(category).toBe('TIME_LOGIC');
    expect(severity).toBe('HIGH');
    expect(riskLevel).toBe('HIGH');
  });
});
