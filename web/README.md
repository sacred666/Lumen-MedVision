# 曦界智影 · Lumen — Web 可视化平台说明

本目录包含 **曦界智影 · Lumen** 的 FastAPI 推理后端与 UI 2.0 静态前端。完整三模式部署与模型权重说明见仓库根目录 [README.md](../README.md)。

## 目录内容

```text
web/
├── app.py                # FastAPI 后端（推理 API + 静态资源托管）
├── requirements.txt      # Web 依赖（fastapi / uvicorn / python-multipart / requests）
├── start.sh              # Linux GPU 容器启动脚本（默认监听 127.0.0.1:8000）
├── open-remote-gpu.ps1   # Windows 一键 SSH 隧道脚本（转发远端 8000 → 本机 18765）
├── smoke_test.py         # API 冒烟测试脚本
└── static/
    ├── index.html        # UI 2.0 入口（8 视图路由壳层）
    └── assets/           # tokens/app CSS、原生 JS 模块、20 例真实演示病例（约 8.6 MB）
```

## 前端页面结构（8 视图）

- `#home`：首页（核心机制、双环验证集指标、方法框架图）
- `#overview`：独立算法概述（三阶段流程、核心模块、公式与实验指标）
- `#studio`：分割工作台（模型与权重、三模式运行环境、数据集管理、单次分割可视化、最近记录）
- `#dataset-isic` / `#dataset-busi`：双模态影像资源库（筛选、排序、网格/列表、本地导入）
- `#detail`：分割可视化详情（三栏阅片、动态阈值与透明度、GT 误差对照、6 类产物导出）
- `#history`：可视化历史记录
- `#guide`：使用指南

## 运行环境自动探测机制

前端 `assets/js/api.js` 与 `assets/js/app.js` 实现统一服务接入层：

1. 启动时（未手动锁定离线模式）或在工作台点击「自动检测服务」/ 留空地址点击「检测连接」时，按优先级并发探测：同源 `location.origin` → 已保存地址 → `http://127.0.0.1:18765` → `http://127.0.0.1:8010`。
2. 校验 `/api/health` 返回的 `status` 与 `cuda` 布尔字段，避免误判本地其他端口服务（如 8000 端口常见占用进程）。
3. 探测命中后自动回填服务地址、切换为 `本地 GPU` 或 `远程 GPU` 已连接状态，刷新真实 GPU / 显存 / PyTorch / CUDA / 权重信息并解锁「开始分割」按钮。

## 常用启动命令

```bash
# 仅静态预览（免 GPU）
python -m http.server 8010 --bind 127.0.0.1 --directory web/static

# 本地 GPU 一体化启动（在仓库根目录执行）
python -m uvicorn app:app --app-dir web --host 127.0.0.1 --port 8010

# 远程 AutoDL 一键启动与端口转发（Windows PowerShell）
.\web\open-remote-gpu.ps1
```

## 前端更新同步至远程容器

修改本地 `web/static/` 后，将 `index.html` 与发生变化的 `assets/` 同步至远端 `/root/autodl-tmp/UGSSM_Inference/web/static/`。后端对 HTML / CSS / JS 已设置 `Cache-Control: no-store`，刷新 `http://127.0.0.1:18765/#studio` 即可看到最新界面。

## 接口冒烟测试

```bash
python web/smoke_test.py --base-url http://127.0.0.1:18765 --output web/smoke_test_result.json
```
