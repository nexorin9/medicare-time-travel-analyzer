/**
 * 规则引擎测试
 * 测试 RuleEngine 类的核心功能
 */

import { RuleEngine } from '@core/RuleEngine';
import { RuleFactory } from '@core/RuleEngine';
import { Rule, RuleCategory, RuleSeverity, PatientRecord } from '@core/models';
import { createNormalPatientRecord } from './utils/test-helpers';

// Mock 规则用于测试
function createMockRule(overrides?: Partial<Rule>): Rule {
  return {
    id: overrides?.id || 'TEST_RULE_001',
    name: overrides?.name || '测试规则',
    category: overrides?.category || RuleCategory.TIME_LOGIC,
    severity: overrides?.severity || RuleSeverity.LOW,
    check: overrides?.check || ((patient: PatientRecord) => ({ passed: true, ruleId: 'TEST_RULE_001', message: '测试通过' })),
    description: overrides?.description,
  };
}

describe('RuleEngine', () => {
  let engine: RuleEngine;

  beforeEach(() => {
    engine = new RuleEngine();
  });

  describe('registerRule', () => {
    it('应该成功注册单个规则', () => {
      const rule = createMockRule({ id: 'RULE_001' });
      engine.registerRule(rule);

      const rules = engine.getRegisteredRules();
      expect(rules.length).toBe(1);
      expect(rules[0].id).toBe('RULE_001');
    });

    it('应该阻止重复注册相同ID的规则', () => {
      const rule = createMockRule({ id: 'RULE_001' });
      engine.registerRule(rule);

      expect(() => engine.registerRule(rule)).toThrow('规则 RULE_001 已存在');
    });

    it('应该支持批量注册规则', () => {
      const rules = [
        createMockRule({ id: 'RULE_001' }),
        createMockRule({ id: 'RULE_002' }),
        createMockRule({ id: 'RULE_003' }),
      ];

      engine.registerRules(rules);
      expect(engine.getRegisteredRules().length).toBe(3);
    });
  });

  describe('removeRule', () => {
    it('应该成功移除已注册的规则', () => {
      const rule = createMockRule({ id: 'RULE_001' });
      engine.registerRule(rule);

      const removed = engine.removeRule('RULE_001');
      expect(removed).toBe(true);
      expect(engine.getRegisteredRules().length).toBe(0);
    });

    it('应该返回 false 当规则不存在时', () => {
      const removed = engine.removeRule('NON_EXISTENT_RULE');
      expect(removed).toBe(false);
    });
  });

  describe('getRulesByCategory', () => {
    it('应该按类别过滤规则', () => {
      engine.registerRule(createMockRule({ id: 'RULE_001', category: RuleCategory.TIME_LOGIC }));
      engine.registerRule(createMockRule({ id: 'RULE_002', category: RuleCategory.TIME_LOGIC }));
      engine.registerRule(createMockRule({ id: 'RULE_003', category: RuleCategory.COST_PATTERN }));

      const timeLogicRules = engine.getRulesByCategory(RuleCategory.TIME_LOGIC);
      expect(timeLogicRules.length).toBe(2);
    });
  });

  describe('getRulesBySeverity', () => {
    it('应该按严重度过滤规则', () => {
      engine.registerRule(createMockRule({ id: 'RULE_001', severity: RuleSeverity.HIGH }));
      engine.registerRule(createMockRule({ id: 'RULE_002', severity: RuleSeverity.MEDIUM }));
      engine.registerRule(createMockRule({ id: 'RULE_003', severity: RuleSeverity.HIGH }));

      const highSeverityRules = engine.getRulesBySeverity(RuleSeverity.HIGH);
      expect(highSeverityRules.length).toBe(2);
    });
  });

  describe('executeRule', () => {
    it('应该执行规则并返回结果', () => {
      const rule = createMockRule({
        id: 'RULE_001',
        check: (patient: PatientRecord) => ({
          passed: true,
          ruleId: 'RULE_001',
          message: '检查通过',
        }),
      });

      const patient = createNormalPatientRecord();
      const result = engine.executeRule(rule, patient);

      expect(result).toEqual(
        expect.objectContaining({
          ruleId: 'RULE_001',
          passed: true,
          message: '检查通过',
        })
      );
    });

    it('应该处理规则执行中的异常', () => {
      const rule = createMockRule({
        id: 'RULE_001',
        check: () => {
          throw new Error('规则执行出错');
        },
      });

      const patient = createNormalPatientRecord();
      const result = engine.executeRule(rule, patient);

      expect(result.passed).toBe(false);
      expect(result.message).toContain('规则执行失败');
    });
  });

  describe('executeAndSummarize', () => {
    it('应该返回执行摘要信息', () => {
      engine.registerRule(createMockRule({ id: 'RULE_001' }));
      engine.registerRule(createMockRule({ id: 'RULE_002' }));

      const patient = createNormalPatientRecord();
      const summary = engine.executeAndSummarize(patient);

      expect(summary).toEqual(
        expect.objectContaining({
          totalRules: 2,
          passedRules: 2,
          failedRules: 0,
        })
      );
    });
  });

  describe('calculateRiskScore', () => {
    it('应该正确计算风险评分', () => {
      const violations = [
        { passed: false, ruleId: 'RULE_001', severity: RuleSeverity.LOW },
        { passed: false, ruleId: 'RULE_002', severity: RuleSeverity.MEDIUM },
        { passed: false, ruleId: 'RULE_003', severity: RuleSeverity.HIGH },
      ] as any[];

      const score = (engine as any).calculateRiskScore(violations);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(100);
    });

    it('没有违反时应该返回 0', () => {
      const score = (engine as any).calculateRiskScore([]);
      expect(score).toBe(0);
    });
  });

  describe('mapSeverityToRiskLevel', () => {
    it('应该正确映射严重度到风险等级', () => {
      expect(engine.mapSeverityToRiskLevel(RuleSeverity.LOW)).toBe('LOW');
      expect(engine.mapSeverityToRiskLevel(RuleSeverity.MEDIUM)).toBe('MEDIUM');
      expect(engine.mapSeverityToRiskLevel(RuleSeverity.HIGH)).toBe('HIGH');
      expect(engine.mapSeverityToRiskLevel(RuleSeverity.CRITICAL)).toBe('HIGH');
    });
  });

  describe('mapRiskScoreToLevel', () => {
    it('应该正确映射评分到风险等级', () => {
      expect(engine.mapRiskScoreToLevel(30)).toBe('LOW');
      expect(engine.mapRiskScoreToLevel(40)).toBe('MEDIUM');
      expect(engine.mapRiskScoreToLevel(50)).toBe('MEDIUM');
      expect(engine.mapRiskScoreToLevel(70)).toBe('HIGH');
      expect(engine.mapRiskScoreToLevel(80)).toBe('HIGH');
    });
  });

  describe('clear', () => {
    it('应该清空所有规则', () => {
      engine.registerRule(createMockRule({ id: 'RULE_001' }));
      engine.registerRule(createMockRule({ id: 'RULE_002' }));

      engine.clear();
      expect(engine.getRegisteredRules().length).toBe(0);
    });
  });
});

describe('RuleFactory', () => {
  it('应该能创建费用倒挂检测规则', () => {
    const rule = RuleFactory.createCostInversionRule();
    expect(rule.id).toBe('COST_INVERSION_001');
    expect(rule.category).toBe(RuleCategory.COST_PATTERN);
    expect(rule.severity).toBe(RuleSeverity.HIGH);
  });

  it('应该能创建诊断-治疗匹配规则', () => {
    const rule = RuleFactory.createDiagnosisTreatmentMatchRule();
    expect(rule).toBeDefined();
    expect(rule.id).toBe('DIAG_TREAT_MATCH_001');
  });

  it('应该能创建时间跳跃检测规则', () => {
    const rule = RuleFactory.createTimeJumpRule();
    expect(rule.id).toBe('TIME_JUMP_001');
  });

  it('应该能创建时间顺序规则', () => {
    const rule = RuleFactory.createTimeOrderRule();
    expect(rule.id).toBe('TIME_ORDER_001');
  });
});
