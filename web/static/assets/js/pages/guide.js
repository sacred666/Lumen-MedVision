/* P07：独立使用指南页面 */
(function (global) {
  const LumenApp = (global.LumenApp = global.LumenApp || {});

  function renderGuidePage(host, store) {
    host.innerHTML = `
      <div class="page-fade">
        <div class="page-header" style="display:flex;align-items:flex-end;justify-content:space-between;flex-wrap:wrap;gap:14px;">
          <div>
            <span class="eyebrow-tag">操作说明与运行模式</span>
            <div class="page-title-row">
              <h1 class="page-title">使用指南</h1>
              <p class="page-subtitle">了解离线演示、本地 GPU 与远程 GPU 三种模式，以及影像导入、分割可视化与量化导出流程。</p>
            </div>
          </div>
          <button type="button" class="btn btn-primary" id="guideGotoStudio">
            进入分割工作台 <svg class="icon"><use href="#i-arrow-right"/></svg>
          </button>
        </div>

        <div class="guide-layout">
          <div class="guide-steps-grid">
            <article class="glass-panel guide-step-card">
              <span class="guide-num">01</span>
              <h3>选择运行模式</h3>
              <p>
                <strong>离线演示</strong>无需 GPU，双击页面或打开静态托管地址即可浏览 20 例真实影像及预计算分割结果；<strong>本地 GPU</strong> 面向拥有 NVIDIA 显卡的本地部署（默认 <code>http://127.0.0.1:8010</code>）；<strong>远程 GPU</strong> 通过 SSH 隧道或 VS Code 端口转发连接远端服务（推荐 <code>http://127.0.0.1:18765</code>）。点击「自动检测 / 检测连接」可自动识别已启动的服务并切换界面。
              </p>
            </article>

            <article class="glass-panel guide-step-card">
              <span class="guide-num">02</span>
              <h3>准备医学影像</h3>
              <p>
                支持 <strong>ISIC 2017</strong> 皮肤镜与 <strong>BUSI</strong> 乳腺超声影像，格式兼容 PNG / JPG / TIFF / BMP / WebP，单文件限制 10 MB 以内；可附加对应真实标注掩码（GT）以计算重叠指标。
              </p>
            </article>

            <article class="glass-panel guide-step-card">
              <span class="guide-num">03</span>
              <h3>选择模型与导入影像</h3>
              <p>
                在工作台切换 ISIC 2017 或 BUSI 对应的 <strong>VM-UNet</strong> 下游微调权重（由 UG-SSM 预训练 Student Encoder 迁移初始化），并从本地资源库选图或导入新图像。
              </p>
            </article>

            <article class="glass-panel guide-step-card">
              <span class="guide-num">04</span>
              <h3>执行分割与可视化</h3>
              <p>
                连接计算服务后点击「开始分割」，模型以 FP32 精度输出 256×256 空间概率。工作台与详情页均支持原图与结果拖动对比、2× 细节放大、二值化阈值调节、分割掩码与概率热图切换。
              </p>
            </article>

            <article class="glass-panel guide-step-card">
              <span class="guide-num">05</span>
              <h3>查看指标与导出结果</h3>
              <p>
                <strong>Dice</strong> 与 <strong>IoU</strong> 基于预测掩码与真实标注（GT）的重叠计算得出，关联 GT 后自动显示数值。支持导出原图、叠加图、掩码、概率图、FP32 <code>.npy</code> 矩阵与 <code>summary.json</code>。
              </p>
            </article>

            <article class="glass-panel guide-step-card">
              <span class="guide-num">06</span>
              <h3>运行环境与部署</h3>
              <p>
                本地与远程 GPU 推理基于支持 CUDA 与 PyTorch 的 Python FastAPI 服务，通过本地启动或端口转发接入工作台；完整部署与权重放置步骤见仓库根目录 <code>README.md</code>。
              </p>
            </article>
          </div>

          <aside class="guide-aside">
            <div class="glass-panel guide-aside-card">
              <h3>数据与指标口径说明</h3>
              <ul>
                <li>预训练阶段的 Teacher、EMA 与课程掩码属于离线表征学习流程，网页推理阶段直接运行下游 VM-UNet 前向计算。</li>
                <li>GPU 连接建立后实时显示硬件型号、显存容量、框架版本与权重加载状态。</li>
                <li>用户导入的影像与真实标注保存在浏览器本地 IndexedDB 中，刷新页面自动恢复。</li>
              </ul>
            </div>

            <div class="glass-panel guide-aside-card">
              <h3>模型与输入规范摘要</h3>
              <ul>
                <li><strong>图像预处理：</strong>转 RGB 并双线性缩放至 256×256，执行标准联合均值归一化。</li>
                <li><strong>模型架构：</strong>基于四阶段 Vision Mamba 编码器（VSS / SS2D）构建的 VM-UNet。</li>
                <li><strong>核心产出：</strong>256×256 FP32 Sigmoid 概率矩阵及可调阈值掩码。</li>
              </ul>
            </div>
          </aside>
        </div>
      </div>
    `;

    host.querySelector("#guideGotoStudio").addEventListener("click", () => store.navigate("studio"));
  }

  LumenApp.Pages = LumenApp.Pages || {};
  LumenApp.Pages.renderGuide = renderGuidePage;
})(window);
