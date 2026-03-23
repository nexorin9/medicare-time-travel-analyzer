/**
 * Jest 测试配置
 * 医保结算时间旅行分析器
 */

/** @type {import('jest').Config} */
const config = {
  // 测试文件匹配模式
  testMatch: ['**/__tests__/**/*.test.ts', '**/*.test.ts'],

  // 模块文件扩展名
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json', 'node'],

  // 转译 ES6+ 代码
  transform: {
    '^.+\\.tsx?$': ['ts-jest', { useESM: false }],
  },

  // 测试环境
  testEnvironment: 'node',

  // collectCoverage: true,
  // coverageDirectory: 'coverage',
  // coverageReporters: ['text', 'html', 'lcov'],

  // 设置超时
  testTimeout: 10000,

  // 模块名映射
  moduleNameMapper: {
    '@core/(.*)': '<rootDir>/src/core/$1',
    '@cli/(.*)': '<rootDir>/src/cli/$1',
    '@report/(.*)': '<rootDir>/src/report/$1',
    '@utils/(.*)': '<rootDir>/src/utils/$1',
  },

  // 处理静态资源
  modulePathIgnorePatterns: ['<rootDir>/dist/', '<rootDir>/node_modules/'],

  // 预设
  preset: 'ts-jest/presets/default-esm',
};

module.exports = config;
