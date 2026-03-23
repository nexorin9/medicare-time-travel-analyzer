#!/bin/bash
# Medicare Time Travel Analyzer - 生成数据脚本 (Linux/Mac)
#
# 仅生成模拟患者数据，不进行分析
# 常用于批量数据生成或测试数据准备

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
NUM_PATIENTS=10
OUTPUT_DIR="data/mock/"

# 解析命令行参数
while getopts "n:o:h" opt; do
    case $opt in
        n) NUM_PATIENTS="$OPTARG" ;;
        o) OUTPUT_DIR="$OPTARG" ;;
        h) echo "用法: $0 [-n 数量] [-o 输出目录]"
           echo "  -n: 生成的患者数量 (默认: 10)"
           echo "  -o: 输出目录 (默认: data/mock/)"
           echo "  -h: 显示此帮助"
           exit 0 ;;
        \?) echo "无效参数: -$OPTARG"
            echo "用法: $0 [-n 数量] [-o 输出目录]"
            exit 1 ;;
    esac
done

echo -e "${BLUE}==========================================${NC}"
echo -e "${BLUE}  医保结算时间旅行分析器 - 生成数据${NC}"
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

# 创建输出目录
mkdir -p "$OUTPUT_DIR"

echo -e "${GREEN}生成参数:${NC}"
echo "  数量: $NUM_PATIENTS"
echo "  输出: $OUTPUT_DIR"
echo ""

# 生成数据
echo -e "${BLUE}正在生成 $NUM_PATIENTS 个患者的模拟数据...${NC}"
node dist/cli/index.js generate \
    --number $NUM_PATIENTS \
    --output "$OUTPUT_DIR" \
    --mode normal

echo ""
echo -e "${GREEN}数据生成完成!${NC}"
echo "  输出目录: $OUTPUT_DIR"
echo ""
echo -e "${YELLOW}文件列表:${NC}"
ls -la "$OUTPUT_DIR"
