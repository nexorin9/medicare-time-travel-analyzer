/**
 * 医保结算时间旅行分析器 - 费用明细生成器
 * 负责生成符合临床逻辑的费用明细，支持与诊断的关联规则
 */

import { v4 as uuidv4 } from 'uuid';
import {
  ChargeItem,
  ChargeCategory,
  DepartmentType,
  Diagnosis,
} from './models';

/**
 * 费用明细生成器配置
 */
export interface ChargeItemGeneratorConfig {
  // 基础配置
  baseCost: number;                         // 科室基础费用倍率
  minItems: number;                         // 最少费用条目数
  maxItems: number;                         // 最多费用条目数

  // 费用类别比例
  categoryRatio: {
    room: number;                           // 住院费用占比
    checkup: number;                        // 检查费用占比
    treatment: number;                      // 治疗费用占比
    medicine: number;                       // 药品费用占比
    material: number;                       // 材料费用占比
    nursing: number;                        // 护理费用占比
  };

  // 项目价格范围
  priceRange: {
    min: number;                            // 最小单价
    max: number;                            // 最大单价
    roomPriceRange: [number, number];       // 病房单价范围
    checkupPriceRange: [number, number];    // 检查单价范围
    treatmentPriceRange: [number, number];  // 治疗单价范围
    medicinePriceRange: [number, number];   // 药品单价范围
    materialPriceRange: [number, number];   // 材料单价范围
    nursingPriceRange: [number, number];    // 护理单价范围
  };
}

/**
 * 默认费用明细生成器配置
 */
export const DEFAULT_CHARGE_CONFIG: ChargeItemGeneratorConfig = {
  baseCost: 1.0,
  minItems: 10,
  maxItems: 30,
  categoryRatio: {
    room: 0.15,
    checkup: 0.35,
    treatment: 0.15,
    medicine: 0.25,
    material: 0.08,
    nursing: 0.07,
  },
  priceRange: {
    min: 5,
    max: 5000,
    roomPriceRange: [100, 800],
    checkupPriceRange: [30, 1000],
    treatmentPriceRange: [20, 300],
    medicinePriceRange: [10, 200],
    materialPriceRange: [2, 50],
    nursingPriceRange: [20, 100],
  },
};

/**
 * 常见检查项目定义
 */
export const CHECKUP_TYPES = [
  { name: '血常规', code: 'CHECK_001', price: 50, category: ChargeCategory.CHECKUP },
  { name: '尿常规', code: 'CHECK_002', price: 40, category: ChargeCategory.CHECKUP },
  { name: '便常规', code: 'CHECK_003', price: 35, category: ChargeCategory.CHECKUP },
  { name: '肝功能', code: 'CHECK_004', price: 80, category: ChargeCategory.CHECKUP },
  { name: '肾功能', code: 'CHECK_005', price: 80, category: ChargeCategory.CHECKUP },
  { name: '血脂', code: 'CHECK_006', price: 120, category: ChargeCategory.CHECKUP },
  { name: '血糖', code: 'CHECK_007', price: 25, category: ChargeCategory.CHECKUP },
  { name: '心电图', code: 'CHECK_008', price: 60, category: ChargeCategory.CHECKUP },
  { name: '胸片', code: 'CHECK_009', price: 200, category: ChargeCategory.CHECKUP },
  { name: '胸部CT', code: 'CHECK_010', price: 500, category: ChargeCategory.CHECKUP },
  { name: '头部CT', code: 'CHECK_011', price: 600, category: ChargeCategory.CHECKUP },
  { name: 'B超', code: 'CHECK_012', price: 150, category: ChargeCategory.CHECKUP },
  { name: '腹部B超', code: 'CHECK_013', price: 180, category: ChargeCategory.CHECKUP },
  { name: '心脏彩超', code: 'CHECK_014', price: 250, category: ChargeCategory.CHECKUP },
  { name: 'MRI', code: 'CHECK_015', price: 800, category: ChargeCategory.CHECKUP },
  { name: '磁共振', code: 'CHECK_016', price: 900, category: ChargeCategory.CHECKUP },
  { name: '骨密度', code: 'CHECK_017', price: 200, category: ChargeCategory.CHECKUP },
  { name: '肺功能', code: 'CHECK_018', price: 150, category: ChargeCategory.CHECKUP },
  { name: '脑电图', code: 'CHECK_019', price: 180, category: ChargeCategory.CHECKUP },
  { name: '肌电图', code: 'CHECK_020', price: 250, category: ChargeCategory.CHECKUP },
];

/**
 * 常见治疗项目定义
 */
export const TREATMENT_TYPES = [
  { name: '静脉输液', code: 'TREAT_001', price: 30, category: ChargeCategory.TREATMENT },
  { name: '静脉点滴', code: 'TREAT_002', price: 35, category: ChargeCategory.TREATMENT },
  { name: '肌肉注射', code: 'TREAT_003', price: 20, category: ChargeCategory.TREATMENT },
  { name: '皮下注射', code: 'TREAT_004', price: 20, category: ChargeCategory.TREATMENT },
  { name: '雾化吸入', code: 'TREAT_005', price: 25, category: ChargeCategory.TREATMENT },
  { name: '物理治疗', code: 'TREAT_006', price: 100, category: ChargeCategory.TREATMENT },
  { name: '康复训练', code: 'TREAT_007', price: 120, category: ChargeCategory.TREATMENT },
  { name: '换药', code: 'TREAT_008', price: 20, category: ChargeCategory.TREATMENT },
  { name: '拆线', code: 'TREAT_009', price: 30, category: ChargeCategory.TREATMENT },
  { name: '灌肠', code: 'TREAT_010', price: 40, category: ChargeCategory.TREATMENT },
  { name: '吸氧', code: 'TREAT_011', price: 50, category: ChargeCategory.TREATMENT },
  { name: '心电监护', code: 'TREAT_012', price: 80, category: ChargeCategory.TREATMENT },
  { name: '吸痰', code: 'TREAT_013', price: 30, category: ChargeCategory.TREATMENT },
  { name: '导尿', code: 'TREAT_014', price: 50, category: ChargeCategory.TREATMENT },
  { name: '采血', code: 'TREAT_015', price: 20, category: ChargeCategory.TREATMENT },
];

/**
 * 常见药品定义
 */
export const MEDICINE_TYPES = [
  { name: '阿莫西林胶囊', code: 'MED_001', price: 25, category: ChargeCategory.MEDICINE, druggableRate: 0.8 },
  { name: '头孢呋辛', code: 'MED_002', price: 45, category: ChargeCategory.MEDICINE, druggableRate: 0.8 },
  { name: '布洛芬胶囊', code: 'MED_003', price: 15, category: ChargeCategory.MEDICINE, druggableRate: 0.8 },
  { name: '对乙酰氨基酚', code: 'MED_004', price: 10, category: ChargeCategory.MEDICINE, druggableRate: 0.8 },
  { name: '维生素C片', code: 'MED_005', price: 10, category: ChargeCategory.MEDICINE, druggableRate: 0.8 },
  { name: '维生素B6', code: 'MED_006', price: 12, category: ChargeCategory.MEDICINE, druggableRate: 0.8 },
  { name: '奥美拉唑', code: 'MED_007', price: 35, category: ChargeCategory.MEDICINE, druggableRate: 0.8 },
  { name: '雷贝拉唑', code: 'MED_008', price: 55, category: ChargeCategory.MEDICINE, druggableRate: 0.8 },
  { name: '阿托伐他汀', code: 'MED_009', price: 45, category: ChargeCategory.MEDICINE, druggableRate: 0.8 },
  { name: '硝苯地平', code: 'MED_010', price: 20, category: ChargeCategory.MEDICINE, druggableRate: 0.8 },
  { name: '氨氯地平', code: 'MED_011', price: 35, category: ChargeCategory.MEDICINE, druggableRate: 0.8 },
  { name: '二甲双胍', code: 'MED_012', price: 25, category: ChargeCategory.MEDICINE, druggableRate: 0.8 },
  { name: '格列美脲', code: 'MED_013', price: 40, category: ChargeCategory.MEDICINE, druggableRate: 0.8 },
  { name: '胰岛素', code: 'MED_014', price: 60, category: ChargeCategory.MEDICINE, druggableRate: 0.6 },
  { name: '低分子肝素', code: 'MED_015', price: 80, category: ChargeCategory.MEDICINE, druggableRate: 0.7 },
  { name: '多巴胺', code: 'MED_016', price: 30, category: ChargeCategory.MEDICINE, druggableRate: 0.6 },
  { name: '多巴酚丁胺', code: 'MED_017', price: 45, category: ChargeCategory.MEDICINE, druggableRate: 0.6 },
  { name: '硝酸甘油', code: 'MED_018', price: 25, category: ChargeCategory.MEDICINE, druggableRate: 0.8 },
  { name: '速尿', code: 'MED_019', price: 15, category: ChargeCategory.MEDICINE, druggableRate: 0.8 },
  { name: '螺内酯', code: 'MED_020', price: 20, category: ChargeCategory.MEDICINE, druggableRate: 0.8 },
];

/**
 * 常见材料定义
 */
export const MATERIAL_TYPES = [
  { name: '一次性注射器', code: 'MAT_001', price: 2, category: ChargeCategory.MATERIAL },
  { name: '一次性输液器', code: 'MAT_002', price: 5, category: ChargeCategory.MATERIAL },
  { name: '输液延长管', code: 'MAT_003', price: 3, category: ChargeCategory.MATERIAL },
  { name: '纱布', code: 'MAT_004', price: 3, category: ChargeCategory.MATERIAL },
  { name: '绷带', code: 'MAT_005', price: 8, category: ChargeCategory.MATERIAL },
  { name: '创可贴', code: 'MAT_006', price: 5, category: ChargeCategory.MATERIAL },
  { name: '棉签', code: 'MAT_007', price: 2, category: ChargeCategory.MATERIAL },
  { name: '酒精棉球', code: 'MAT_008', price: 1, category: ChargeCategory.MATERIAL },
  { name: '碘伏', code: 'MAT_009', price: 5, category: ChargeCategory.MATERIAL },
  { name: '采血管', code: 'MAT_010', price: 3, category: ChargeCategory.MATERIAL },
  { name: '留置针', code: 'MAT_011', price: 15, category: ChargeCategory.MATERIAL },
  { name: '导尿管', code: 'MAT_012', price: 20, category: ChargeCategory.MATERIAL },
  { name: '胃管', code: 'MAT_013', price: 25, category: ChargeCategory.MATERIAL },
  { name: '氧气面罩', code: 'MAT_014', price: 10, category: ChargeCategory.MATERIAL },
  { name: '心电监护电极片', code: 'MAT_015', price: 8, category: ChargeCategory.MATERIAL },
];

/**
 * 费用明细生成器类
 * 负责根据科室、诊断、住院天数等因素生成符合临床逻辑的费用明细
 */
export class ChargeItemGenerator {
  private config: ChargeItemGeneratorConfig;

  /**
   * 构造函数
   * @param config 费用明细生成器配置
   */
  constructor(config: ChargeItemGeneratorConfig = DEFAULT_CHARGE_CONFIG) {
    this.config = { ...config };
  }

  /**
   * 获取配置
   * @returns 配置对象
   */
  public getConfig(): ChargeItemGeneratorConfig {
    return this.config;
  }

  /**
   * 设置配置
   * @param config 新配置
   */
  public setConfig(config: Partial<ChargeItemGeneratorConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * 根据科室基础费用计算实际费用
   * @param dept 科室
   * @param baseCost 基础费用
   * @returns 实际费用
   */
  private calculateDeptCost(dept: DepartmentType, baseCost: number): number {
    const deptMultiplier: Record<DepartmentType, number> = {
      [DepartmentType.INTERNAL]: 1.0,
      [DepartmentType.SURGERY]: 1.2,
      [DepartmentType.ICU]: 2.5,
      [DepartmentType.EMERGENCY]: 1.3,
      [DepartmentType.OBSTRICS]: 0.9,
      [DepartmentType.PEDIATRICS]: 0.8,
      [DepartmentType.OTHER]: 1.0,
    };
    return baseCost * deptMultiplier[dept] * this.config.baseCost;
  }

  /**
   * 生成病房费用
   * @param dept 科室
   * @param days 住院天数
   * @param chargeTime 费用时间
   * @returns 费用明细
   */
  public generateRoomCharge(
    dept: DepartmentType,
    days: number,
    chargeTime: string
  ): ChargeItem {
    const basePrice = this.getPriceRange(ChargeCategory.ROOM)[0];
    const adjustedPrice = this.calculateDeptCost(dept, basePrice);
    const totalCost = adjustedPrice * days;

    return {
      itemId: uuidv4(),
      itemCode: 'ROOM_001',
      itemName: `${dept}_病房`,
      category: ChargeCategory.ROOM,
      unitPrice: adjustedPrice,
      quantity: days,
      totalCost,
      chargeTime,
      dept,
      operator: 'NURSE_001',
      isDruggable: true,
      druggableRate: 0.8,
    };
  }

  /**
   * 生成护理费用
   * @param dept 科室
   * @param days 住院天数
   * @param chargeTime 费用时间
   * @returns 费用明细
   */
  public generateNursingCharge(
    dept: DepartmentType,
    days: number,
    chargeTime: string
  ): ChargeItem {
    const basePrice = this.getPriceRange(ChargeCategory.NURSING)[0];
    const adjustedPrice = this.calculateDeptCost(dept, basePrice);
    const totalCost = adjustedPrice * days;

    return {
      itemId: uuidv4(),
      itemCode: 'NURSING_001',
      itemName: '一级护理',
      category: ChargeCategory.NURSING,
      unitPrice: adjustedPrice,
      quantity: days,
      totalCost,
      chargeTime,
      dept,
      operator: 'NURSE_001',
      isDruggable: true,
      druggableRate: 0.6,
    };
  }

  /**
   * 生成检查项目
   * @param dept 科室
   * @param diagnosis 诊断（可选，用于关联）
   * @param chargeTime 费用时间
   * @returns 费用明细
   */
  public generateCheckupItem(
    dept: DepartmentType,
    diagnosis?: Diagnosis,
    chargeTime?: string
  ): ChargeItem {
    const checkupTypes = this.selectCheckupByDiagnosis(diagnosis);
    const checkup = checkupTypes[Math.floor(Math.random() * checkupTypes.length)];
    const basePrice = checkup.price;
    const adjustedPrice = this.calculateDeptCost(dept, basePrice);
    const quantity = Math.floor(Math.random() * 3) + 1;
    const totalCost = adjustedPrice * quantity;

    return {
      itemId: uuidv4(),
      itemCode: checkup.code,
      itemName: checkup.name,
      category: checkup.category,
      unitPrice: adjustedPrice,
      quantity,
      totalCost,
      chargeTime: chargeTime || new Date().toISOString(),
      dept,
      operator: 'TECH_001',
      isDruggable: false,
    };
  }

  /**
   * 根据诊断选择检查项目
   * @param diagnosis 诊断
   * @returns 检查项目列表
   */
  private selectCheckupByDiagnosis(diagnosis?: Diagnosis): typeof CHECKUP_TYPES {
    if (!diagnosis) return CHECKUP_TYPES;

    const code = diagnosis.code;
    const relatedChecks: typeof CHECKUP_TYPES = [];

    // 根据诊断代码筛选相关检查
    if (code.startsWith('J')) {
      // 呼吸系统疾病
      relatedChecks.push(
        CHECKUP_TYPES.find(c => c.code === 'CHECK_009')!, // 胸片
        CHECKUP_TYPES.find(c => c.code === 'CHECK_010')!, // 胸部CT
        CHECKUP_TYPES.find(c => c.code === 'CHECK_018')!  // 肺功能
      );
    }
    if (code.startsWith('I')) {
      // 循环系统疾病
      relatedChecks.push(
        CHECKUP_TYPES.find(c => c.code === 'CHECK_008')!, // 心电图
        CHECKUP_TYPES.find(c => c.code === 'CHECK_014')!, // 心脏彩超
        TREATMENT_TYPES.find(t => t.code === 'TREAT_012')!  // 心电监护
      );
    }
    if (code.startsWith('E')) {
      // 内分泌疾病（糖尿病）
      relatedChecks.push(
        CHECKUP_TYPES.find(c => c.code === 'CHECK_007')!  // 血糖
      );
    }
    if (code.startsWith('K')) {
      // 消化系统疾病
      relatedChecks.push(
        CHECKUP_TYPES.find(c => c.code === 'CHECK_013')!  // 腹部B超
      );
    }
    if (code.startsWith('R')) {
      // 症状体征
      relatedChecks.push(
        CHECKUP_TYPES.find(c => c.code === 'CHECK_001')!, // 血常规
        CHECKUP_TYPES.find(c => c.code === 'CHECK_002')!  // 尿常规
      );
    }

    // 如果有相关检查，返回相关检查+常规检查；否则返回所有检查
    return relatedChecks.length > 0
      ? [...relatedChecks, ...CHECKUP_TYPES.slice(0, 5)]
      : CHECKUP_TYPES;
  }

  /**
   * 生成治疗项目
   * @param dept 科室
   * @param diagnosis 诊断（可选，用于关联）
   * @param chargeTime 费用时间
   * @returns 费用明细
   */
  public generateTreatmentItem(
    dept: DepartmentType,
    diagnosis?: Diagnosis,
    chargeTime?: string
  ): ChargeItem {
    const treatmentTypes = this.selectTreatmentByDiagnosis(diagnosis);
    const treatment = treatmentTypes[Math.floor(Math.random() * treatmentTypes.length)];
    const basePrice = treatment.price;
    const adjustedPrice = this.calculateDeptCost(dept, basePrice);
    const quantity = Math.floor(Math.random() * 7) + 1;
    const totalCost = adjustedPrice * quantity;

    return {
      itemId: uuidv4(),
      itemCode: treatment.code,
      itemName: treatment.name,
      category: treatment.category,
      unitPrice: adjustedPrice,
      quantity,
      totalCost,
      chargeTime: chargeTime || new Date().toISOString(),
      dept,
      operator: 'NURSE_001',
      isDruggable: false,
    };
  }

  /**
   * 根据诊断选择治疗项目
   * @param diagnosis 诊断
   * @returns 治疗项目列表
   */
  private selectTreatmentByDiagnosis(diagnosis?: Diagnosis): typeof TREATMENT_TYPES {
    if (!diagnosis) return TREATMENT_TYPES;

    const code = diagnosis.code;
    const relatedTreatments: typeof TREATMENT_TYPES = [];

    if (code.startsWith('J')) {
      // 呼吸系统疾病 - 雾化、吸氧
      relatedTreatments.push(
        TREATMENT_TYPES.find(t => t.code === 'TREAT_005')!, // 雾化吸入
        TREATMENT_TYPES.find(t => t.code === 'TREAT_011')!  // 吸氧
      );
    }
    if (code.startsWith('I')) {
      // 循环系统疾病 - 心电监护
      relatedTreatments.push(
        TREATMENT_TYPES.find(t => t.code === 'TREAT_012')!  // 心电监护
      );
    }
    if (code.startsWith('S') || code.startsWith('T')) {
      // 损伤 - 换药、清创
      relatedTreatments.push(
        TREATMENT_TYPES.find(t => t.code === 'TREAT_008')!  // 换药
      );
    }

    return relatedTreatments.length > 0
      ? [...relatedTreatments, ...TREATMENT_TYPES.slice(0, 5)]
      : TREATMENT_TYPES;
  }

  /**
   * 生成药品项目
   * @param dept 科室
   * @param diagnosis 诊断（可选，用于关联）
   * @param chargeTime 费用时间
   * @returns 费用明细
   */
  public generateMedicineItem(
    dept: DepartmentType,
    diagnosis?: Diagnosis,
    chargeTime?: string
  ): ChargeItem {
    const medicineTypes = this.selectMedicineByDiagnosis(diagnosis);
    const medicine = medicineTypes[Math.floor(Math.random() * medicineTypes.length)];
    const basePrice = medicine.price;
    const adjustedPrice = this.calculateDeptCost(dept, basePrice);
    const quantity = Math.floor(Math.random() * 10) + 3;
    const totalCost = adjustedPrice * quantity;

    return {
      itemId: uuidv4(),
      itemCode: medicine.code,
      itemName: medicine.name,
      category: medicine.category,
      unitPrice: adjustedPrice,
      quantity,
      totalCost,
      chargeTime: chargeTime || new Date().toISOString(),
      dept,
      operator: 'PHARM_001',
      isDruggable: true,
      druggableRate: medicine.druggableRate,
    };
  }

  /**
   * 根据诊断选择药品
   * @param diagnosis 诊断
   * @returns 药品列表
   */
  private selectMedicineByDiagnosis(diagnosis?: Diagnosis): typeof MEDICINE_TYPES {
    if (!diagnosis) return MEDICINE_TYPES;

    const code = diagnosis.code;
    const relatedMedicines: typeof MEDICINE_TYPES = [];

    if (code.startsWith('I10') || code.startsWith('I11') || code.startsWith('I12')) {
      // 高血压相关
      relatedMedicines.push(
        MEDICINE_TYPES.find(m => m.code === 'MED_010')!, // 硝苯地平
        MEDICINE_TYPES.find(m => m.code === 'MED_011')!  // 氨氯地平
      );
    }
    if (code.startsWith('E11') || code.startsWith('E10')) {
      // 糖尿病
      relatedMedicines.push(
        MEDICINE_TYPES.find(m => m.code === 'MED_012')!, // 二甲双胍
        MEDICINE_TYPES.find(m => m.code === 'MED_013')!  // 格列美脲
      );
    }
    if (code.startsWith('J0') || code.startsWith('J1') || code.startsWith('J2')) {
      // 呼吸道感染
      relatedMedicines.push(
        MEDICINE_TYPES.find(m => m.code === 'MED_001')!, // 阿莫西林
        MEDICINE_TYPES.find(m => m.code === 'MED_002')!  // 头孢呋辛
      );
    }
    if (code.startsWith('K2') || code.startsWith('K3')) {
      // 消化性溃疡
      relatedMedicines.push(
        MEDICINE_TYPES.find(m => m.code === 'MED_007')!  // 奥美拉唑
      );
    }
    if (code.startsWith('I21')) {
      // 急性心肌梗死
      relatedMedicines.push(
        MEDICINE_TYPES.find(m => m.code === 'MED_018')!, // 硝酸甘油
        MEDICINE_TYPES.find(m => m.code === 'MED_015')!  // 低分子肝素
      );
    }

    return relatedMedicines.length > 0
      ? [...relatedMedicines, ...MEDICINE_TYPES.slice(0, 5)]
      : MEDICINE_TYPES;
  }

  /**
   * 生成材料项目
   * @param dept 科室
   * @param diagnosis 诊断（可选，用于关联）
   * @param chargeTime 费用时间
   * @returns 费用明细
   */
  public generateMaterialItem(
    dept: DepartmentType,
    diagnosis?: Diagnosis,
    chargeTime?: string
  ): ChargeItem {
    void diagnosis; // 保留参数以供未来使用
    const material = MATERIAL_TYPES[Math.floor(Math.random() * MATERIAL_TYPES.length)];
    const basePrice = material.price;
    const adjustedPrice = this.calculateDeptCost(dept, basePrice);
    const quantity = Math.floor(Math.random() * 5) + 1;
    const totalCost = adjustedPrice * quantity;

    return {
      itemId: uuidv4(),
      itemCode: material.code,
      itemName: material.name,
      category: material.category,
      unitPrice: adjustedPrice,
      quantity,
      totalCost,
      chargeTime: chargeTime || new Date().toISOString(),
      dept,
      operator: 'NURSE_001',
      isDruggable: false,
    };
  }

  /**
   * 根据费用类别获取价格范围
   * @param category 费用类别
   * @returns 价格范围 [最小值, 最大值]
   */
  private getPriceRange(category: ChargeCategory): [number, number] {
    switch (category) {
      case ChargeCategory.ROOM:
        return this.config.priceRange.roomPriceRange;
      case ChargeCategory.CHECKUP:
        return this.config.priceRange.checkupPriceRange;
      case ChargeCategory.TREATMENT:
        return this.config.priceRange.treatmentPriceRange;
      case ChargeCategory.MEDICINE:
        return this.config.priceRange.medicinePriceRange;
      case ChargeCategory.MATERIAL:
        return this.config.priceRange.materialPriceRange;
      case ChargeCategory.NURSING:
        return this.config.priceRange.nursingPriceRange;
      default:
        return [this.config.priceRange.min, this.config.priceRange.max];
    }
  }

  /**
   * 生成费用明细列表
   * @param admissionTime 入院时间
   * @param dischargeTime 出院时间
   * @param dept 科室
   * @param hospitalStayDays 住院天数
   * @param diagnoses 诊断列表
   * @returns 费用明细列表
   */
  public generateChargeItems(
    admissionTime: string,
    dischargeTime: string,
    dept: DepartmentType,
    hospitalStayDays: number,
    diagnoses: Diagnosis[] = []
  ): { chargeItems: ChargeItem[]; totalCharges: number } {
    void dischargeTime; // 保留参数以供未来使用
    void hospitalStayDays; // 保留参数以供未来使用
    const chargeItems: ChargeItem[] = [];
    let totalCharges = 0;

    // 计算总费用基数
    const baseCost = this.calculateDeptCost(dept, 1000);
    const totalEstimatedCost = baseCost * (1 + hospitalStayDays * 0.5);

    // 1. 病房费用（固定占比）
    const roomDays = hospitalStayDays;
    const roomCharge = this.generateRoomCharge(dept, roomDays, admissionTime);
    chargeItems.push(roomCharge);
    totalCharges += roomCharge.totalCost;

    // 2. 护理费用（固定占比）
    const nursingCharge = this.generateNursingCharge(dept, hospitalStayDays, admissionTime);
    chargeItems.push(nursingCharge);
    totalCharges += nursingCharge.totalCost;

    // 3. 检查费用（按诊断关联）
    const checkupCount = Math.floor(Math.random() * 4) + 2;
    for (let i = 0; i < checkupCount; i++) {
      // 优先关联主要诊断
      const diagnosis = diagnoses.find(d => d.isMain) || diagnoses[0];
      const checkup = this.generateCheckupItem(dept, diagnosis);
      chargeItems.push(checkup);
      totalCharges += checkup.totalCost;
    }

    // 4. 治疗费用
    const treatmentCount = Math.floor(Math.random() * 3) + 1;
    for (let i = 0; i < treatmentCount; i++) {
      const diagnosis = diagnoses.find(d => d.isMain) || diagnoses[0];
      const treatment = this.generateTreatmentItem(dept, diagnosis);
      chargeItems.push(treatment);
      totalCharges += treatment.totalCost;
    }

    // 5. 药品费用（按诊断关联）
    const medicineCount = Math.floor(Math.random() * 8) + 5;
    for (let i = 0; i < medicineCount; i++) {
      const diagnosis = diagnoses.find(d => d.isMain) || diagnoses[0];
      const medicine = this.generateMedicineItem(dept, diagnosis);
      chargeItems.push(medicine);
      totalCharges += medicine.totalCost;
    }

    // 6. 材料费用
    const materialCount = Math.floor(Math.random() * 3) + 1;
    for (let i = 0; i < materialCount; i++) {
      const material = this.generateMaterialItem(dept);
      chargeItems.push(material);
      totalCharges += material.totalCost;
    }

    // 7. 根据总费用目标调整数量（如果需要）
    const feeTarget = totalEstimatedCost;
    if (totalCharges < feeTarget * 0.8) {
      // 费用不足，增加药品
      for (let i = 0; i < 5; i++) {
        const diagnosis = diagnoses.find(d => d.isMain) || diagnoses[0];
        const medicine = this.generateMedicineItem(dept, diagnosis);
        chargeItems.push(medicine);
        totalCharges += medicine.totalCost;
      }
    }

    // 8. 按比例调整各类费用数量
    this.adjustChargeRatio(chargeItems, totalCharges, hospitalStayDays);

    return { chargeItems, totalCharges };
  }

  /**
   * 调整费用比例
   * @param chargeItems 费用明细列表
   * @param totalCharges 总费用
   * @param hospitalStayDays 住院天数
   */
  private adjustChargeRatio(
    chargeItems: ChargeItem[],
    totalCharges: number,
    hospitalStayDays: number
  ): void {
    void hospitalStayDays; // 保留参数以供未来使用
    const ratios = this.config.categoryRatio;

    // 统计当前各类费用
    const current: Record<string, number> = {
      [ChargeCategory.ROOM]: 0,
      [ChargeCategory.CHECKUP]: 0,
      [ChargeCategory.TREATMENT]: 0,
      [ChargeCategory.MEDICINE]: 0,
      [ChargeCategory.MATERIAL]: 0,
      [ChargeCategory.NURSING]: 0,
    };

    for (const item of chargeItems) {
      current[item.category] += item.totalCost;
    }

    // 调整药品费用以匹配比例
    const targetMedicine = totalCharges * ratios.medicine;
    const currentMedicine = current[ChargeCategory.MEDICINE];
    const medicineDiff = targetMedicine - currentMedicine;
    if (Math.abs(medicineDiff) > totalCharges * 0.05) {
      const adjustCount = Math.floor(Math.abs(medicineDiff) / 50);
      for (let i = 0; i < adjustCount; i++) {
        const medicine = MEDICINE_TYPES[Math.floor(Math.random() * MEDICINE_TYPES.length)];
        chargeItems.push({
          itemId: uuidv4(),
          itemCode: medicine.code,
          itemName: medicine.name,
          category: medicine.category,
          unitPrice: medicine.price,
          quantity: 5,
          totalCost: medicine.price * 5,
          chargeTime: new Date().toISOString(),
          dept: DepartmentType.INTERNAL,
          operator: 'PHARM_001',
          isDruggable: true,
          druggableRate: 0.8,
        });
      }
    }
  }

  /**
   * 生成费用汇总统计
   * @param chargeItems 费用明细列表
   * @returns 费用统计
   */
  public generateChargeSummary(chargeItems: ChargeItem[]): Record<string, any> {
    const summary: Record<string, number> = {
      total: 0,
      room: 0,
      checkup: 0,
      treatment: 0,
      medicine: 0,
      material: 0,
      nursing: 0,
    };

    for (const item of chargeItems) {
      summary.total += item.totalCost;
      if (item.category === ChargeCategory.ROOM) summary.room += item.totalCost;
      else if (item.category === ChargeCategory.CHECKUP) summary.checkup += item.totalCost;
      else if (item.category === ChargeCategory.TREATMENT) summary.treatment += item.totalCost;
      else if (item.category === ChargeCategory.MEDICINE) summary.medicine += item.totalCost;
      else if (item.category === ChargeCategory.MATERIAL) summary.material += item.totalCost;
      else if (item.category === ChargeCategory.NURSING) summary.nursing += item.totalCost;
    }

    return {
     ...summary,
      itemTotal: chargeItems.length,
      averageItemCost: chargeItems.length > 0 ? summary.total / chargeItems.length : 0,
    };
  }
}
