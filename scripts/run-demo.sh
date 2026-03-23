#!/bin/bash
# Medicare Time Travel Analyzer - 演示模式运行脚本 (Linux/Mac)
#
# 一键运行完整分析流程：生成数据 → 运行规则 → LLM 报告
# 用于演示和测试工具能力

set -e

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# 项目目录
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo -e "${BLUE}==========================================${NC}"
echo -e "${BLUE}  医保结算时间旅行分析器 - 演示模式${NC}"
echo -e "${BLUE}==========================================${NC}"
echo ""

# 检查 Node.js 是否安装
if ! command -v node &> /dev/null; then
    echo -e "${RED}错误: Node.js 未安装${NC}"
    echo "请安装 Node.js (>= 16) 后重新运行"
    exit 1
fi

# 检查 npm 是否安装
if ! command -v npm &> /dev/null; then
    echo -e "${RED}错误: npm 未安装${NC}"
    exit 1
fi

echo -e "${GREEN}当前环境:${NC}"
echo "  Node.js: $(node --version)"
echo "  npm: $(npm --version)"
echo ""

# 检查是否已安装依赖
if [ ! -d "node_modules" ]; then
    echo -e "${YELLOW}未检测到依赖，正在安装...${NC}"
    npm install
fi

# 检查是否已构建
if [ ! -d "dist" ]; then
    echo -e "${YELLOW}未检测到构建产物，正在编译 TypeScript...${NC}"
    npm run build
fi

# 检查 data/example 目录是否存在
if [ ! -d "data/example" ]; then
    echo -e "${YELLOW}正在生成示例数据...${NC}"
    node dist/cli/index.js generate -n 5 -o data/example/
fi

echo ""
echo -e "${BLUE}------------------------------------------${NC}"
echo -e "${BLUE}  Step 1: 生成模拟数据${NC}"
echo -e "${BLUE}------------------------------------------${NC}"

# 生成数据
node dist/cli/index.js generate \
    --number 10 \
    --output data/mock/ \
    --mode demo

echo ""
echo -e "${GREEN}数据生成完成!${NC}"
echo "  输出目录: data/mock/"

echo ""
echo -e "${BLUE}------------------------------------------${NC}"
echo -e "${BLUE}  Step 2: 运行规则引擎分析${NC}"
echo -e "${BLUE}------------------------------------------${NC}"

# 分析数据
node dist/cli/index.js analyze \
    --input data/mock/ \
    --output data/output/

echo ""
echo -e "${GREEN}规则分析完成!${NC}"
echo "  输出目录: data/output/"

echo ""
echo -e "${BLUE}------------------------------------------${NC}"
echo -e "${BLUE}  Step 3: 生成分析报告${NC}"
echo -e "${BLUE}------------------------------------------${NC}"

# 生成报告（演示模式，使用本地模拟 LLM）
node dist/cli/index.js report \
    --input data/output/analysis_result.json \
    --output data/output/report.md \
    --mode demo

echo ""
echo -e "${GREEN}报告生成完成!${NC}"
echo "  报告位置: data/output/report.md"

echo ""
echo -e "${BLUE}==========================================${NC}"
echo -e "${GREEN}  演示完成!${NC}"
echo -e "${BLUE}==========================================${NC}"
echo ""
echo -e "${YELLOW}查看结果:${NC}"
echo "  分析结果: data/output/analysis_result.json"
echo "  报告文件: data/output/report.md"
echo ""
echo -e "${YELLOW}打开报告查看详细信息:${NC}"
echo "  open data/output/report.md"
