# Medicare Time Travel Analyzer - 生成数据脚本 (Windows PowerShell)
#
# 仅生成模拟患者数据，不进行分析
# 常用于批量数据生成或测试数据准备

# 颜色定义 (PowerShell)
$Red = "`e[0;31m"
$Green = "`e[0;32m"
$Yellow = "`e[1;33m"
$Blue = "`e[0;34m"
$NC = "`e[0m"

# 默认值
$NumPatients = 10
$OutputDir = "data/mock/"

# 解析命令行参数
for ($i = 0; $i -lt $args.Count; $i++) {
    switch -regex ($args[$i]) {
        '-n' { $NumPatients = $args[++$i] }
        '-o' { $OutputDir = $args[++$i] }
        '-h' { Write-Host "用法: .\generate-data.ps1 [-n 数量] [-o 输出目录]"
               Write-Host "  -n: 生成的患者数量 (默认: 10)"
               Write-Host "  -o: 输出目录 (默认: data/mock/)"
               Write-Host "  -h: 显示此帮助"
               exit 0 }
    }
}

Write-Host "$Blue==========================================$NC"
Write-Host "$Blue  医保结算时间旅行分析器 - 生成数据$NC"
Write-Host "$Blue==========================================$NC"
Write-Host ""

# 检查 Node.js
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "$Red错误: Node.js 未安装$NC"
    exit 1
}

# 检查是否已构建
if (-not (Test-Path "dist")) {
    Write-Host "$Yellow未检测到构建产物，正在编译 TypeScript...$NC"
    npm run build
}

# 创建输出目录
New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null

Write-Host "$Green生成参数:$NC"
Write-Host "  数量: $NumPatients"
Write-Host "  输出: $OutputDir"
Write-Host ""

# 生成数据
Write-Host "$Blue正在生成 $NumPatients 个患者的模拟数据...$NC"
node dist/cli/index.js generate `
    --number $NumPatients `
    --output $OutputDir `
    --mode normal

Write-Host ""
Write-Host "$Green数据生成完成!$NC"
Write-Host "  输出目录: $OutputDir"
Write-Host ""
Write-Host "$Yellow文件列表:$NC"
Get-ChildItem -Path $OutputDir | Format-Table Name, Length, LastWriteTime
