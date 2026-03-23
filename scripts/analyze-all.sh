#!/bin/bash
# Medicare Time Travel Analyzer - 批量分析脚本 (Linux/Mac)
#
# 分析当前 data/output/ 目录中的所有分析结果
# 常用于批量处理已生成的数据

set -e

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# 项目目录
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# 默认值
INPUT_DIR="data/output/"
OUTPUT_DIR="data/output/"

# 解析命令行参数
while getopts "i:o:h" opt; do
    case $opt in
        i) INPUT_DIR="$OPTARG" ;;
        o) OUTPUT_DIR="$OPTARG" ;;
        h) echo "用法: $0 [-i 输入目录] [-o 输出目录]"
           echo "  -i: 输入目录，包含分析结果 JSON 文件 (默认: data/output/)"
           echo "  -o: 输出目录 (默认: data/output/)"
           echo "  -h: 显示此帮助"
           exit 0 ;;
        \?) echo "无效参数: -$OPTARG"
            echo "用法: $0 [-i 输入目录] [-o 输出目录]"
            exit 1 ;;
    esac
done

echo -e "${BLUE}==========================================${NC}"
echo -e "${BLUE}  医保结算时间旅行分析器 - 批量分析${NC}"
echo -e "${BLUE}==========================================${NC}"
echo ""

# 检查 Node.js
if ! command -v node &> /dev/null; then
    echo -e "${RED}错误: Node.js 未安装${NC}"
    exit 1
fi

# 检查是否已构建
if [ ! -d "dist" ]; then
    echo -e "${YELLOW}未检测到构建产物，正在编译 TypeScript...${NC}"
    npm run build
fi

# 检查输入目录
if [ ! -d "$INPUT_DIR" ]; then
    echo -e "${RED}错误: 输入目录不存在: $INPUT_DIR${NC}"
    exit 1
fi

echo -e "${GREEN}分析参数:${NC}"
echo "  输入目录: $INPUT_DIR"
echo "  输出目录: $OUTPUT_DIR"
echo ""

# 查找所有分析结果文件
ANALYSIS_FILES=$(find "$INPUT_DIR" -name "analysis_result.json" -type f 2>/dev/null)

if [ -z "$ANALYSIS_FILES" ]; then
    echo -e "${YELLOW}未找到分析结果文件 (analysis_result.json)${NC}"
    echo ""
    echo -e "${YELLOW}提示:${NC}"
    echo "  1. 运行 generate-data.sh 生成数据"
    echo "  2. 运行 analyze 命令分析数据"
    echo ""
    echo "  示例:"
    echo "    ./scripts/generate-data.sh"
    echo "    npm run analyze -- --input data/mock/ --output data/output/"
    exit 0
fi

echo -e "${BLUE}找到以下分析文件:${NC}"
echo "$ANALYSIS_FILES"
echo ""

# 计数
FILE_COUNT=$(echo "$ANALYSIS_FILES" | wc -l)
echo -e "${GREEN}共找到 $FILE_COUNT 个分析结果文件${NC}"
echo ""

# 处理每个文件
SUCCESS_COUNT=0
FAIL_COUNT=0

for FILE in $ANALYSIS_FILES; do
    FILENAME=$(basename "$FILE" .json)
    OUTPUT_FILE="$OUTPUT_DIR/${FILENAME}_report.md"

    echo -e "${BLUE}处理: $FILENAME${NC}"

    if node dist/cli/index.js report \
        --input "$FILE" \
        --output "$OUTPUT_FILE" \
        --mode normal 2>/dev/null; then
        echo -e "  ${GREEN}✓ 报告已生成: $OUTPUT_FILE${NC}"
        ((SUCCESS_COUNT++))
    else
        echo -e "  ${RED}✗ 处理失败${NC}"
        ((FAIL_COUNT++))
    fi
    echo ""
done

echo -e "${BLUE}==========================================${NC}"
echo -e "${GREEN}  批量分析完成!${NC}"
echo -e "${BLUE}==========================================${NC}"
echo ""
echo -e "${GREEN}结果:${NC}"
echo "  成功: $SUCCESS_COUNT"
echo "  失败: $FAIL_COUNT"
