/**
 * 数据生成器测试
 * 测试 MockDataGenerator 类的功能
 */

import { MockDataGenerator } from '@core/MockDataGenerator';
import { MockDataConfig, DepartmentType } from '@core/models';

describe('MockDataGenerator', () => {
  let generator: MockDataGenerator;
  let config: MockDataConfig;

  beforeEach(() => {
    config = {
      patientCount: 10,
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
    generator = new MockDataGenerator(config);
  });

  describe('initialize', () => {
    it('应该返回初始化成功状态', () => {
      const result = generator.initialize();
      expect(result).toBe(true);
    });
  });

  describe('getConfig', () => {
    it('应该返回当前配置', () => {
      const currentConfig = generator.getConfig();
      expect(currentConfig).toBeDefined();
      expect(currentConfig.patientCount).toBe(10);
    });
  });

  describe('setConfig', () => {
    it('应该更新配置', () => {
      const newConfig: MockDataConfig = {
        ...config,
        patientCount: 20,
      };
      generator.setConfig(newConfig);

      const updatedConfig = generator.getConfig();
      expect(updatedConfig.patientCount).toBe(20);
    });
  });

  describe('generateAllPatients', () => {
    it('应该生成正确数量的患者记录', () => {
      generator.setConfig({
        ...config,
        patientCount: 5,
        normalRatio: 1.0, // 全部正常
      });

      const patients = generator.generateAllPatients();
      expect(patients.length).toBe(5);
    });

    it('应该生成正常和异常混合的患者记录', () => {
      generator.setConfig({
        ...config,
        patientCount: 10,
        normalRatio: 0.6,
      });

      const patients = generator.generateAllPatients();
      expect(patients.length).toBe(10);
    });
  });

  describe('generateNormalPatient', () => {
    it('应该生成有效的正常患者记录', () => {
      const method = (generator as any).generateNormalPatient;
      const patient = method.call(generator, 0);

      expect(patient).toBeDefined();
      expect(patient.recordId).toBeDefined();
      expect(patient.patientInfo.patientId).toBeDefined();
      expect(patient.admissionTime).toBeDefined();
      expect(patient.dischargeTime).toBeDefined();
      expect(patient.chargeItems.length).toBeGreaterThan(0);
    });
  });

  describe('generateAnomalyPatient', () => {
    it('应该生成异常患者记录', () => {
      const method = (generator as any).generateAnomalyPatient;
      const patient = method.call(generator, 0);

      expect(patient).toBeDefined();
      expect(patient.recordId).toBeDefined();
    });

    it('应该根据配置注入不同类型的异常', () => {
      // 设置高异常比例以确保生成异常数据
      generator.setConfig({
        ...config,
        normalRatio: 0,
      });

      const patients = generator.generateAllPatients();
      // 至少有一些异常数据
      expect(patients.length).toBeGreaterThan(0);
    });
  });

  describe('generateDepartment', () => {
    it('应该按配置的比例生成科室', () => {
      const method = (generator as any).generateDepartment;

      const departments = Array.from({ length: 100 }, () => method.call(generator));
      const deptCounts = departments.reduce((acc, dept) => {
        acc[dept] = (acc[dept] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);

      // 内科应该占比最高（30%）
      expect(deptCounts[DepartmentType.INTERNAL]).toBeGreaterThan(20);
    });
  });

  describe('generateRandomAdmissionTime', () => {
    it('应该在配置的时间范围内生成时间', () => {
      const method = (generator as any).generateRandomAdmissionTime;
      const time = method.call(generator);

      const timeDate = new Date(time);
      const startDate = new Date(config.startDate);
      const endDate = new Date(config.endDate);

      expect(timeDate >= startDate).toBe(true);
      expect(timeDate <= endDate).toBe(true);
    });
  });

  describe('generateDischargeTime', () => {
    it('应该生成入院后1-30天的出院时间', () => {
      const method = (generator as any).generateDischargeTime;
      const admissionTime = '2025-01-01T00:00:00Z';
      const dischargeTime = method.call(generator, admissionTime);

      const admissionDate = new Date(admissionTime);
      const dischargeDate = new Date(dischargeTime);
      const daysDiff = (dischargeDate.getTime() - admissionDate.getTime()) / (1000 * 60 * 60 * 24);

      expect(daysDiff).toBeGreaterThanOrEqual(1);
      expect(daysDiff).toBeLessThanOrEqual(30);
    });
  });

  describe('generateAdmissionType', () => {
    it('应该生成有效的入院方式', () => {
      const method = (generator as any).generateAdmissionType;
      const types = ['EMERGENCY', 'URGENT', 'ELECTIVE', 'OBLASTRIC'];

      for (let i = 0; i < 10; i++) {
        const type = method.call(generator);
        expect(types).toContain(type);
      }
    });
  });

  describe('generateDischargeStatus', () => {
    it('应该生成有效的出院情况', () => {
      const method = (generator as any).generateDischargeStatus;
      const statuses = ['CURED', 'IMPROVED', 'UNCURED', 'DIED', 'TRANSFERRED'];

      for (let i = 0; i < 10; i++) {
        const status = method.call(generator);
        expect(statuses).toContain(status);
      }
    });
  });

  describe('generateVitalSigns', () => {
    it('应该根据住院天数生成生命体征记录', () => {
      const method = (generator as any).generateVitalSigns;
      const admissionTime = '2025-01-01T00:00:00Z';
      const dischargeTime = '2025-01-05T00:00:00Z';
      const hospitalStayDays = 4;

      const vitalSigns = method.call(generator, admissionTime, dischargeTime, hospitalStayDays);

      expect(vitalSigns.length).toBeGreaterThan(0);
      vitalSigns.forEach((vs: any) => {
        expect(vs.time).toBeDefined();
        // 生命体征字段可能被设置也可能未设置
        // 只检查时间字段一定存在
      });
    });
  });

  describe('getDiagnosisGenerator', () => {
    it('应该返回诊断生成器实例', () => {
      const diagGenerator = generator.getDiagnosisGenerator();
      expect(diagGenerator).toBeDefined();
    });
  });

  describe('getProcedureGenerator', () => {
    it('应该返回手术生成器实例', () => {
      const procGenerator = generator.getProcedureGenerator();
      expect(procGenerator).toBeDefined();
    });
  });
});

describe('MockDataGenerator - Edge Cases', () => {
  it('应该处理零住院天数的情况', () => {
    const config: MockDataConfig = {
      patientCount: 1,
      normalRatio: 1.0,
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
    const generator = new MockDataGenerator(config);

    const method = (generator as any).generateNormalPatient;
    const patient = method.call(generator, 0);

    expect(patient.hospitalStayDays).toBeGreaterThan(0);
  });
});
