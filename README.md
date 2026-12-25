# 曦界智影 · Lumen MedVision

![曦界智影 · Lumen MedVision 封面](docs/cover.png)

基于 **UG-SSM（不确定性引导自监督视觉状态空间模型）** 预训练编码器迁移与 **VM-UNet** 下游微调的医学影像病灶分割可视化平台，支持 **ISIC 2017**（皮肤镜）与 **BUSI**（乳腺超声）双模态分割、多视图对比阅片、动态阈值重算与量化结果导出。

- **开源仓库**：<https://github.com/sacred666/Lumen-MedVision>
- **权重与演示视频**：<https://github.com/sacred666/Lumen-MedVision/releases/tag/v1.0.0>

---

## 一、核心特性

- **同一套网页，自适应三种运行模式**：
  - **离线演示（零 GPU / 零安装）**：内置 20 例真实医学影像及预计算分割产物（ISIC 2017 × 10、BUSI × 10），支持本地双击或 **GitHub Pages** 直接访问。
  - **本地 GPU（同源部署）**：本机具备 NVIDIA GPU 时，通过 `uvicorn` 启动 FastAPI 服务，浏览器打开单个地址 `http://127.0.0.1:8010` 同时托管界面与推理 API。
  - **远程 GPU（SSH 隧道 / VS Code 转发）**：本机无显卡时，将远端 GPU 计算服务转发至本机端口（推荐 `18765`），网页端自动探测并切换为已连接状态。
- **启动即自动探测服务**：页面加载（未手动锁定离线模式）或留空地址点击「检测连接 / 自动检测服务」时，并发探测同源、`http://127.0.0.1:18765` 与 `http://127.0.0.1:8010`，校验服务格式后自动回填地址、同步真实 GPU 型号 / 显存 / PyTorch / CUDA 版本与权重状态，并解锁「开始分割」。
- **完整 8 视图工作流**：首页、独立算法概述、分割工作台、ISIC 2017 资源库、BUSI 资源库、分割可视化详情、可视化历史记录、使用指南。
- **专业阅片与实时量化**：支持原图、拖动对比、红色叠加、二值掩码、概率热图（蓝紫→青→黄→红伪彩与 `0.0–1.0` 色带）、真实标注（GT）与动态 GT 误差对照；支持 2× 放大、键盘微调对比线、FP32 `.npy` 概率矩阵解析与阈值实时重算。关联 GT 后实时计算 Dice 与 IoU。
- **完整产物导出**：支持导出原图 PNG、叠加图 PNG、二值掩码 PNG、概率图 PNG、原始 FP32 `.npy` 概率矩阵与 `summary.json`。

---

## 二、仓库结构

```text
.
├── README.md                     # 本说明文件
├── .gitignore                    # 排除大体积权重、SSH 配置与临时输出
├── inference/                    # 推理与模型核心代码
│   ├── infer.py                  # 命令行推理与公共预处理 / 权重校验函数
│   ├── models/                   # VM-UNet 编码器与分割网络定义
│   ├── requirements.txt          # Python 数值与视觉基础依赖
│   ├── setup_remote.sh           # Linux GPU 环境与 mamba-ssm 预编译 wheel 安装脚本
│   ├── run_inference.sh          # 批量样例前向推理脚本
│   ├── weights/                  # [需自行下载放入] 权重目录（见第四节）
│   │   ├── isic_best_dice.pt
│   │   └── busi_best_dice.pt
│   └── samples/                  # [可选] 原始测试影像与标注
└── web/                          # 前后端一体化可视化平台
    ├── app.py                    # FastAPI 后端（推理 API + 静态资源托管）
    ├── requirements.txt          # Web 后端依赖
    ├── start.sh                  # Linux GPU 容器启动脚本（默认监听 127.0.0.1:8000）
    ├── open-remote-gpu.ps1       # Windows 一键 SSH 隧道启动脚本（转发至本机 18765）
    ├── smoke_test.py             # API 端到端冒烟测试脚本
    └── static/                   # 纯静态前端源码（仅约 8.6 MB，兼容 GitHub Pages）
        ├── index.html            # 页面入口
        └── assets/               # 样式、原生 JS 模块与 20 例真实演示病例
```

---

## 三、三种复现方式

按自身设备条件选择**任意一种**即可运行同一个网页界面。

### 方式一：离线演示（无 GPU，最快复现）

1. **直接打开本地文件**：克隆或下载仓库后，用现代浏览器（Chrome / Edge）直接双击打开：
   ```text
   web/static/index.html
   ```
   如需避免浏览器的 `file://` 本地矩阵读取限制、体验**动态阈值滑块**与 **GT 误差对照**，可在仓库根目录起一个轻量静态 HTTP 服务：
   ```bash
   python -m http.server 8010 --bind 127.0.0.1 --directory web/static
   ```
   随后访问 `http://127.0.0.1:8010/#studio`。
2. **在线预览（可选）**：将仓库部署到 **GitHub Pages**（源目录选 `web/static`），即可通过单个公网链接直接演示全部 8 个视图与 20 例真实样例。

> 离线模式下无需安装 PyTorch 或下载 `.pt` 权重，前端自动保留「未连接 / 离线演示」状态，可浏览 20 例真实病例的多视图结果并导入本地图像预览。

### 方式二：本地 NVIDIA GPU 部署（同源实时推理）

适用于拥有兼容 CUDA 的 NVIDIA 显卡的电脑（Linux 或 Windows WSL2）。

1. **准备环境与依赖**
   - 参考 `inference/setup_remote.sh` 创建 Python 环境并安装 PyTorch（CUDA 12.1）、`mamba-ssm 2.2.4` 预编译 wheel；
   - 安装基础与 Web 依赖：
     ```bash
     pip install -r inference/requirements.txt
     pip install -r web/requirements.txt
     ```
2. **放置模型权重**（见第四节），确保以下路径存在：
   - `inference/weights/isic_best_dice.pt`
   - `inference/weights/busi_best_dice.pt`
3. **启动一体化前后端服务**（仓库根目录执行）：
   ```bash
   python -m uvicorn app:app --app-dir web --host 127.0.0.1 --port 8010
   ```
   `web/app.py` 已自动兼容 `inference/` 与 `web/` 并列的目录结构，无需修改源码。
4. **打开网页**：浏览器访问 `http://127.0.0.1:8010/#studio`。页面启动时会自动探测同源 `/api/health`，自动切换至 **本地 GPU · 已连接**，并显示真实 GPU 型号、显存、PyTorch / CUDA 版本与权重状态。

### 方式三：远程 GPU 服务器连接（本机无需显卡）

当模型权重与 CUDA 环境部署在远程 Linux GPU 主机（如 AutoDL，容器默认目录 `/root/autodl-tmp/UGSSM_Inference`）时，**受浏览器安全沙箱限制，网页无法直接发起 SSH 连接**，需先通过下列任一方式启动远端服务并完成端口转发：

#### 方案 A：Windows 一键脚本（推荐）

1. 在本地新建 `web/autodl-ssh.conf`（已加入 `.gitignore`），参考格式：
   ```text
   Host AutoDL-MyGPU
       HostName <你的服务器域名或IP>
       Port <SSH端口>
       User root
       IdentityFile ~/.ssh/id_rsa
   ```
2. 在项目根目录打开 PowerShell 运行：
   ```powershell
   .\web\open-remote-gpu.ps1
   ```
   脚本会自动绑定物理网卡（默认 `WLAN`，有线网可传 `-NetworkInterface`）、SSH 登录并按需执行远端 `bash web/start.sh`、将远端 `127.0.0.1:8000` 转发至本机 `127.0.0.1:18765`；待 `/api/health` 就绪后自动打开：
   ```text
   http://127.0.0.1:18765/#studio
   ```
   演示期间保持该 PowerShell 终端开启以维持隧道。

#### 方案 B：使用 VS Code Remote-SSH 端口转发

1. 通过 VS Code Remote-SSH 连接到远程 GPU 主机，在远端终端启动 FastAPI 服务：
   ```bash
   cd /root/autodl-tmp/UGSSM_Inference
   bash web/start.sh
   ```
   > 若自行用通用 Python 环境部署，也可执行 `python -m uvicorn app:app --app-dir web --host 127.0.0.1 --port 8000`。
2. 在 VS Code 底部 **「端口」** 面板添加或确认远端 `8000` 端口已转发至本机 `18765`（或 `8010`）。
3. 打开**同一个网页**（`http://127.0.0.1:18765/#studio` 或本地双击 `web/static/index.html#studio`）：
   - 页面会自动探测 `18765` / `8010`，或点击「检测连接 / 自动检测服务」一键接入；
   - 检测到就绪服务后自动回填地址、切换 UI 为 **远程 GPU · 已连接** 并解锁实时分割。

> **端口提示**：部分 Windows 电脑的本地 `8000` 端口可能被其他软件占用（如本地打印服务），因此本机访问与转发统一推荐 `18765` 或 `8010`。

---

## 四、模型权重获取与放置

两个微调下游权重体积各约 **314.2 MB**，请从本仓库 **Release `v1.0.0`**（<https://github.com/sacred666/Lumen-MedVision/releases/tag/v1.0.0>）下载后放入对应目录：

| 任务 | 预训练来源 | 下游数据集 | 最佳验证 Global Dice | 下载链接 | 放置路径 |
|---|---|---|---:|---|---|
| 皮肤镜病灶分割 | PAD-UFES-20 | ISIC 2017 | 90.57% | [isic_best_dice.pt](https://github.com/sacred666/Lumen-MedVision/releases/download/v1.0.0/isic_best_dice.pt) | `inference/weights/isic_best_dice.pt` |
| 乳腺超声病灶分割 | BUS-BRA | BUSI | 82.85% | [busi_best_dice.pt](https://github.com/sacred666/Lumen-MedVision/releases/download/v1.0.0/busi_best_dice.pt) | `inference/weights/busi_best_dice.pt` |

演示视频与封面同样收录于该 Release：[Lumen_MedVision_Demo.mp4](https://github.com/sacred666/Lumen-MedVision/releases/download/v1.0.0/Lumen_MedVision_Demo.mp4) · [Lumen_MedVision_Cover.png](https://github.com/sacred666/Lumen-MedVision/releases/download/v1.0.0/Lumen_MedVision_Cover.png) · [Lumen_MedVision_Demo.srt](https://github.com/sacred666/Lumen-MedVision/releases/download/v1.0.0/Lumen_MedVision_Demo.srt)。

两套权重加载时自动匹配 222 个完整模型张量。

---

## 五、接口契约与验收测试

| 接口 | 方法 | 说明 |
|---|---|---|
| `/api/health` | `GET` | 返回 CUDA 可用性、GPU 型号、显存、PyTorch / CUDA 版本、权重存在性与加载状态 |
| `/api/models` | `GET` | 返回 ISIC 2017 与 BUSI 下游权重元数据与验证集记录 |
| `/api/models/load` | `POST` | 按需将指定任务（`isic` / `busi`）权重预加载至显存 |
| `/api/segment` | `POST` | `multipart/form-data`（`file`、`task`、`threshold`），执行单次 FP32 前向分割 |
| `/api/results/{run_id}/{kind}` | `GET` | 获取产物：`original` / `overlay` / `mask` / `probability` / `npy` / `summary` |

服务启动后可运行端到端冒烟测试：

```bash
python web/smoke_test.py --base-url http://127.0.0.1:8010 --output web/smoke_test_result.json
```

---

## 六、输入规范与指标口径

- **支持格式**：PNG / JPG / TIFF / BMP / WebP，单文件不超过 10 MB，宽高范围 `16–10000` 像素。
- **推理预处理**：转 RGB → 双线性缩放至 `256×256` → `ToTensor` → 对 `C/H/W` 联合减均值（不除标准差），输出 `256×256` FP32 Sigmoid 概率矩阵与二值掩码。
- **评价指标口径**：
  - 首页展示的 `90.57%`（ISIC 2017）与 `82.85%`（BUSI）为下游微调验证集最佳 Global Dice；
  - 工作台与详情页中的单图 Dice / IoU 基于当前预测掩码与关联的真实标注（GT）计算；未关联 GT 时显示 `—`；
  - 预训练阶段的 Teacher、EMA 与课程掩码属于离线表征学习流程，网页分割阶段直接加载下游 VM-UNet 权重执行一次前向计算。

---

## 七、参考实测摘要

- 实测环境：NVIDIA GeForce RTX 3060（12 GB）、PyTorch `2.2.2+cu121`、CUDA `12.1`、FP32；
- 峰值已分配显存：约 `197.01 MiB`；
- 20 例内置样例汇总统计（阈值 `0.50`）：
  - ISIC 2017（n=10）：Dice 均值 `0.9493 ± 0.0330`，中位数 `0.9558`，稳态前向均值 `18.46 ms`；
  - BUSI（n=10）：Dice 均值 `0.7661 ± 0.2790`，中位数 `0.8906`，稳态前向均值 `14.58 ms`。

---

## 八、开源与致谢

- 包含完整源码、配置、20 例公开基准演示样例与配套文档。
- 本仓库代码遵循教学科研演示规范，具体依赖版本见 `inference/requirements.txt` 与 `web/requirements.txt`。
