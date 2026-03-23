# Medicare Time Travel Analyzer - 批量分析脚本 (Windows PowerShell)
#
# 分析当前 data/output/ 目录中的所有分析结果
# 常用于批量处理已生成的数据

# 颜色定义 (PowerShell)
$Red = "`e[0;31m"
$Green = "`e[0;32m"
$Yellow = "`e[1;33m"
$Blue = "`e[0;34m"
$NC = "`e[0m"

# 默认值
$InputDir = "data/output/"
$OutputDir = "data/output/"

# 解析命令行参数
for ($i = 0; $i -lt $args.Count; $i++) {
    switch -regex ($args[$i]) {
        '-i' { $InputDir = $args[++$i] }
        '-o' { $OutputDir = $args[++$i] }
        '-h' { Write-Host "用法: .\analyze-all.ps1 [-i 输入目录] [-o 输出目录]"
               Write-Host "  -i: 输入目录，包含分析结果 JSON 文件 (默认: data/output/)"
               Write-Host "  -o: 输出目录 (默认: data/output/)"
               Write-Host "  -h: 显示此帮助"
               exit 0 }
    }
}

Write-Host "$Blue==========================================$NC"
Write-Host "$Blue  医保结算时间旅行分析器 - 批量分析$NC"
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

# 检查输入目录
if (-not (Test-Path $InputDir)) {
    Write-Host "$Red错误: 输入目录不存在: $InputDir$NC"
    exit 1
}

Write-Host "$Green分析参数:$NC"
Write-Host "  输入目录: $InputDir"
Write-Host "  输出目录: $OutputDir"
Write-Host ""

# 查找所有分析结果文件
$AnalysisFiles = Get-ChildItem -Path $InputDir -Filter "analysis_result.json" -Recurse | Where-Object { $_.PSIsContainer -eq $false }

if ($AnalysisFiles.Count -eq 0) {
    Write-Host "$Yellow未找到分析结果文件 (analysis_result.json)$NC"
    Write-Host ""
    Write-Host "$Yellow提示:$NC"
    Write-Host "  1. 运行 generate-data.ps1 生成数据"
    Write-Host "  2. 运行 analyze 命令分析数据"
    Write-Host ""
    Write-Host "  示例:"
    Write-Host "    .\scripts\generate-data.ps1"
    Write-Host "    npm run analyze -- --input data/mock/ --output data/output/"
    exit 0
}

Write-Host "$Blue找到以下分析文件:$NC"
$AnalysisFiles | ForEach-Object { Write-Host "  " $_.FullName }
Write-Host ""

# 计数
$FileCount = $AnalysisFiles.Count
Write-Host "$Green共找到 $FileCount 个分析结果文件$NC"
Write-Host ""

# 处理每个文件
$SuccessCount = 0
$FailCount = 0

foreach ($File in $AnalysisFiles) {
    $Filename = [System.IO.Path]::GetFileNameWithoutExtension($File.Name)
    $OutputFile = Join-Path $OutputDir "${Filename}_report.md"

    Write-Host "$Blue处理: $Filename$NC"

    try {
        node dist/cli/index.js report `
            --input $File.FullName `
            --output $OutputFile `
            --mode normal *> $null

        Write-Host "  $Green✓ 报告已生成: $OutputFile$NC"
        $SuccessCount++
    } catch {
        Write-Host "  $Red✗ 处理失败$NC"
        $FailCount++
    }
    Write-Host ""
}

Write-Host "$Blue==========================================$NC"
Write-Host "$Green  批量分析完成!$NC"
Write-Host "$Blue==========================================$NC"
Write-Host ""
Write-Host "$Green结果:$NC"
Write-Host "  成功: $SuccessCount"
Write-Host "  失败: $FailCount"
