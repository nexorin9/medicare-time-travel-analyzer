# Medicare Time Travel Analyzer - 演示模式运行脚本 (Windows PowerShell)
#
# 一键运行完整分析流程：生成数据 → 运行规则 → LLM 报告
# 用于演示和测试工具能力

# 颜义定义 (PowerShell)
$Red = "`e[0;31m"
$Green = "`e[0;32m"
$Yellow = "`e[1;33m"
$Blue = "`e[0;34m"
$NC = "`e[0m"

# 项目目录
$ProjectDir = Split-Path -Parent $PSScriptRoot

Write-Host "$Blue==========================================$NC"
Write-Host "$Blue  医保结算时间旅行分析器 - 演示模式$NC"
Write-Host "$Blue==========================================$NC"
Write-Host ""

# 检查 Node.js 是否安装
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "$Red错误: Node.js 未安装$NC"
    Write-Host "请安装 Node.js (>= 16) 后重新运行"
    exit 1
}

# 检查 npm 是否安装
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    Write-Host "$Red错误: npm 未安装$NC"
    exit 1
}

Write-Host "$Green当前环境:$NC"
Write-Host "  Node.js: $(node --version)"
Write-Host "  npm: $(npm --version)"
Write-Host ""

# 检查是否已安装依赖
if (-not (Test-Path "node_modules")) {
    Write-Host "$Yellow未检测到依赖，正在安装...$NC"
    npm install
}

# 检查是否已构建
if (-not (Test-Path "dist")) {
    Write-Host "$Yellow未检测到构建产物，正在编译 TypeScript...$NC"
    npm run build
}

# 检查 data/example 目录是否存在
if (-not (Test-Path "data/example")) {
    Write-Host "$Yellow正在生成示例数据...$NC"
    node dist/cli/index.js generate -n 5 -o data/example/
}

Write-Host ""
Write-Host "$Blue------------------------------------------$NC"
Write-Host "$Blue  Step 1: 生成模拟数据$NC"
Write-Host "$Blue------------------------------------------$NC"

# 生成数据
node dist/cli/index.js generate `
    --number 10 `
    --output data/mock/ `
    --mode demo

Write-Host ""
Write-Host "$Green数据生成完成!$NC"
Write-Host "  输出目录: data/mock/"

Write-Host ""
Write-Host "$Blue------------------------------------------$NC"
Write-Host "$Blue  Step 2: 运行规则引擎分析$NC"
Write-Host "$Blue------------------------------------------$NC"

# 分析数据
node dist/cli/index.js analyze `
    --input data/mock/ `
    --output data/output/

Write-Host ""
Write-Host "$Green规则分析完成!$NC"
Write-Host "  输出目录: data/output/"

Write-Host ""
Write-Host "$Blue------------------------------------------$NC"
Write-Host "$Blue  Step 3: 生成分析报告$NC"
Write-Host "$Blue------------------------------------------$NC"

# 生成报告（演示模式，使用本地模拟 LLM）
node dist/cli/index.js report `
    --input data/output/analysis_result.json `
    --output data/output/report.md `
    --mode demo

Write-Host ""
Write-Host "$Green报告生成完成!$NC"
Write-Host "  报告位置: data/output/report.md"

Write-Host ""
Write-Host "$Blue==========================================$NC"
Write-Host "$Green  演示完成!$NC"
Write-Host "$Blue==========================================$NC"
Write-Host ""
Write-Host "$Yellow查看结果:$NC"
Write-Host "  分析结果: data/output/analysis_result.json"
Write-Host "  报告文件: data/output/report.md"
Write-Host ""
Write-Host "$Yellow打开报告查看详细信息:$NC"
Write-Host "  start data/output/report.md"
