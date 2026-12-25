/* P01-B：独立算法概述页渲染模块（严格区分于 #home 首页） */
(function (global) {
  const LumenApp = (global.LumenApp = global.LumenApp || {});

  const ALGO_TABS = [
    { id: "framework", label: "方法框架", icon: "#i-box" },
    { id: "modules", label: "核心模块", icon: "#i-layers" },
    { id: "strategy", label: "训练策略", icon: "#i-sliders" },
    { id: "transfer", label: "下游迁移", icon: "#i-network" },
    { id: "results", label: "实验结果", icon: "#i-bar-chart" },
  ];

  function renderFrameworkTab(store) {
    const fwSvg = LumenApp.renderFrameworkSvg ? LumenApp.renderFrameworkSvg() : "";
    return `
      <section class="algo-main-grid">
        <!-- 左：UG-SSM 方法框架矢量图 -->
        <div class="glass-panel algo-framework-card">
          <div class="panel-head">
            <div class="panel-title-wrap">
              <svg class="icon"><use href="#i-box"/></svg>
              <h2>UG-SSM 方法框架</h2>
            </div>
            <span class="badge badge-purple">自监督预训练阶段</span>
          </div>
          <div class="framework-svg-wrap">
            ${fwSvg}
          </div>
        </div>

        <!-- 右：方法要点 5 项 -->
        <div class="glass-panel algo-points-card">
          <div class="panel-head">
            <div class="panel-title-wrap">
              <svg class="icon"><use href="#i-layers"/></svg>
              <h2>方法要点</h2>
            </div>
          </div>
          <ul class="algo-points-list">
            <li>
              <div class="algo-point-icon"><svg class="icon"><use href="#i-layers"/></svg></div>
              <div class="algo-point-body">
                <strong>动量教师–学生框架</strong>
                <span>构建 Teacher–Student 结构，通过 EMA 动量更新教师网络，提供稳定的重建与表征指导。</span>
              </div>
            </li>
            <li>
              <div class="algo-point-icon"><svg class="icon"><use href="#i-activity"/></svg></div>
              <div class="algo-point-body">
                <strong>基于重建的不确定性估计</strong>
                <span>利用教师网络的重建误差估计图像各区域的重建难度，作为不确定性度量 <i>U</i>。</span>
              </div>
            </li>
            <li>
              <div class="algo-point-icon"><svg class="icon"><use href="#i-grid"/></svg></div>
              <div class="algo-point-body">
                <strong>不确定性引导的课程掩码</strong>
                <span>根据重建难度自适应调整掩码采样偏好，由易到难逐步聚焦边界模糊区域。</span>
              </div>
            </li>
            <li>
              <div class="algo-point-icon"><svg class="icon"><use href="#i-network"/></svg></div>
              <div class="algo-point-body">
                <strong>特征一致性学习</strong>
                <span>通过特征一致性损失 <i>L</i><sub>feat</sub> 增强教师与学生在潜在表征空间的语义一致性。</span>
              </div>
            </li>
            <li>
              <div class="algo-point-icon"><svg class="icon"><use href="#i-box"/></svg></div>
              <div class="algo-point-body">
                <strong>编码器迁移至下游分割</strong>
                <span>将预训练得到的 Student Encoder 迁移至 VM-UNet，在皮肤镜与乳腺超声分割任务微调。</span>
              </div>
            </li>
          </ul>
        </div>
      </section>

      <section class="algo-bottom-grid">
        <!-- 整体流程 01 -> 02 -> 03 -->
        <div class="glass-panel algo-subcard">
          <div class="panel-head">
            <div class="panel-title-wrap">
              <svg class="icon"><use href="#i-layers"/></svg>
              <h2>整体流程</h2>
            </div>
          </div>
          <div class="algo-flow-row">
            <div class="algo-flow-step">
              <div class="flow-step-top">
                <span class="flow-num tabular">01</span>
                <svg class="icon"><use href="#i-layers"/></svg>
              </div>
              <strong>自监督预训练</strong>
              <span>在大量无标注图像上进行 UG-SSM 预训练</span>
            </div>
            <span class="flow-arrow" aria-hidden="true">&rarr;</span>
            <div class="algo-flow-step">
              <div class="flow-step-top">
                <span class="flow-num tabular">02</span>
                <svg class="icon"><use href="#i-box"/></svg>
              </div>
              <strong>下游分割训练</strong>
              <span>迁移 Student Encoder 至 VM-UNet 并微调</span>
            </div>
            <span class="flow-arrow" aria-hidden="true">&rarr;</span>
            <div class="algo-flow-step">
              <div class="flow-step-top">
                <span class="flow-num tabular">03</span>
                <svg class="icon"><use href="#i-monitor"/></svg>
              </div>
              <strong>分割可视化应用</strong>
              <span>加载微调权重执行单次前向分割</span>
            </div>
          </div>
        </div>

        <!-- 关键公式 -->
        <div class="glass-panel algo-subcard">
          <div class="panel-head">
            <div class="panel-title-wrap">
              <span class="fx-mark" aria-hidden="true"><i>f</i><sub>x</sub></span>
              <h2>关键公式</h2>
            </div>
          </div>
          <div class="algo-formula-list">
            <div class="algo-formula-item"><i>L</i><sub>pre</sub> = <i>L</i><sub>rec</sub> + <i>α</i><i>L</i><sub>feat</sub></div>
            <div class="algo-formula-item"><i>L</i><sub>rec</sub> = <span class="algo-norm">‖<i>x</i> &minus; <span class="algo-hat">x</span>‖</span><sub>1</sub></div>
            <div class="algo-formula-item"><i>L</i><sub>feat</sub> = <span class="algo-norm">‖<i>z</i><sub>t</sub> &minus; <i>z</i><sub>s</sub>‖</span><span class="algo-scripts"><sup>2</sup><sub>2</sub></span></div>
            <div class="algo-formula-item"><i>U</i> = <i>E</i>(<i>x</i>, <span class="algo-hat">x</span><sub>t</sub>)</div>
          </div>
        </div>

        <!-- 分割验证指标 -->
        <div class="glass-panel algo-subcard">
          <div class="panel-head">
            <div class="panel-title-wrap">
              <svg class="icon"><use href="#i-bar-chart"/></svg>
              <h2>分割验证指标</h2>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" id="algoOpenDetailModal">
              <svg class="icon"><use href="#i-external"/></svg> 流程说明
            </button>
          </div>
          <table class="algo-results-table">
            <thead>
              <tr>
                <th>数据集</th>
                <th>模态</th>
                <th>Dice &uarr;</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <div class="algo-ds-cell">
                    <img src="assets/cases/isic/ISIC_0000025_overlay.png" alt="ISIC 2017" />
                    <strong>ISIC 2017</strong>
                  </div>
                </td>
                <td style="color:var(--text-secondary);">皮肤镜</td>
                <td class="tabular"><strong>90.57%</strong></td>
              </tr>
              <tr>
                <td>
                  <div class="algo-ds-cell">
                    <img src="assets/cases/busi/benign_101_overlay.png" alt="BUSI" />
                    <strong>BUSI</strong>
                  </div>
                </td>
                <td style="color:var(--text-secondary);">乳腺超声</td>
                <td class="tabular"><strong>82.85%</strong></td>
              </tr>
            </tbody>
          </table>
          <p class="algo-table-note">下游分割微调权重对应验证集最佳 Global Dice。</p>
        </div>
      </section>
    `;
  }

  function renderSubTabDetail(tabId) {
    if (tabId === "modules") {
      return `
        <section class="algo-detail-grid">
          <div class="glass-panel algo-subcard">
            <div class="panel-head"><div class="panel-title-wrap"><svg class="icon"><use href="#i-cpu"/></svg><h2>Vision Mamba / VSS 编码器骨架</h2></div><span class="badge badge-purple">四阶段分层建模</span></div>
            <p class="algo-prose">基于视觉状态空间模型构建 4 阶段分层编码器（<code>VMUNetEncoder</code>），输入 256&times;256 RGB 影像经 <code>PatchEmbed2D</code>（patch=4）映射后，在阶段间通过 <code>PatchMerging2D</code> 进行 2&times; 空间下采样并逐级翻倍特征维度。</p>
            <div class="algo-spec-grid">
              <div class="sub-panel algo-spec-item"><span>通道维度（4 阶段）</span><strong class="tabular">[96, 192, 384, 768]</strong></div>
              <div class="sub-panel algo-spec-item"><span>VSS 堆叠深度</span><strong class="tabular">[2, 2, 2, 2]</strong></div>
              <div class="sub-panel algo-spec-item"><span>状态空间扫描</span><strong>SS2D 四向选择扫描</strong></div>
              <div class="sub-panel algo-spec-item"><span>解码端跳跃通道</span><strong class="tabular">[768, 384, 192, 96]</strong></div>
            </div>
          </div>
          <div class="glass-panel algo-subcard">
            <div class="panel-head"><div class="panel-title-wrap"><svg class="icon"><use href="#i-layers"/></svg><h2>Teacher–Student 预训练双分支</h2></div></div>
            <ul class="algo-bullets">
              <li><strong>Teacher 分支：</strong>接收完整无遮挡图像 <i>x</i>，提取表征 <i>z</i><sub>t</sub> 并重建图像 <i>x̂</i><sub>t</sub>，用于产出稳定的重建难度参考与潜空间目标特征。</li>
              <li><strong>Student 分支：</strong>接收经课程掩码遮挡后的图像 <i>x</i><sub>mask</sub>，迫使模型依据可见上下文和长程状态空间依赖推理被遮挡区域结构。</li>
              <li><strong>SS2D 线性复杂度：</strong>沿着四个正交扫描路径展开二维图像块，兼顾高分辨率医学影像全局感受野与推理计算效率。</li>
            </ul>
          </div>
        </section>
      `;
    }
    if (tabId === "strategy") {
      return `
        <section class="algo-detail-grid">
          <div class="glass-panel algo-subcard">
            <div class="panel-head"><div class="panel-title-wrap"><svg class="icon"><use href="#i-sliders"/></svg><h2>不确定性估计与课程掩码策略</h2></div><span class="badge badge-cyan">Curriculum Masking</span></div>
            <ul class="algo-bullets">
              <li><strong>重建误差不确定性 <i>U</i> = <i>E</i>(<i>x</i>, <i>x̂</i><sub>t</sub>)：</strong>在 Patch 尺度度量教师网络的重建残差，病灶模糊边缘及低对比组织通常呈现更高的重建不确定性。</li>
              <li><strong>由易到难课程调度：</strong>预训练初期倾向均匀随机遮挡以建立全局解剖先验；随训练推进，逐步提高高不确定性区域的遮挡权重，强化边缘感知。</li>
              <li><strong>EMA 动量演进：</strong>教师参数不直接参与梯度反传，而是通过指数移动平均从学生参数平滑更新，保证掩码估计信号稳定收敛。</li>
            </ul>
          </div>
          <div class="glass-panel algo-subcard">
            <div class="panel-head"><div class="panel-title-wrap"><span class="fx-mark"><i>L</i></span><h2>联合预训练损失目标</h2></div></div>
            <div class="algo-formula-list">
              <div class="algo-formula-item">总预训练目标：<i>L</i><sub>pre</sub> = <i>L</i><sub>rec</sub> + <i>α</i><i>L</i><sub>feat</sub></div>
              <div class="algo-formula-item">像素级重建误差：<i>L</i><sub>rec</sub> = <span class="algo-norm">‖<i>x</i> &minus; <span class="algo-hat">x</span><sub>s</sub>‖</span><sub>1</sub></div>
              <div class="algo-formula-item">特征一致性对齐：<i>L</i><sub>feat</sub> = <span class="algo-norm">‖<i>z</i><sub>t</sub> &minus; <i>z</i><sub>s</sub>‖</span><span class="algo-scripts"><sup>2</sup><sub>2</sub></span></div>
            </div>
            <p class="algo-prose" style="margin-top:12px;">特征一致性项将学生分支从遮挡输入提取的编码 <i>z</i><sub>s</sub> 对齐至教师基于完整影像提取的 <i>z</i><sub>t</sub>，提升抗遮挡与抗边界模糊鲁棒性。</p>
          </div>
        </section>
      `;
    }
    if (tabId === "transfer") {
      return `
        <section class="algo-detail-grid">
          <div class="glass-panel algo-subcard">
            <div class="panel-head"><div class="panel-title-wrap"><svg class="icon"><use href="#i-network"/></svg><h2>预训练至下游分割的工程迁移</h2></div><span class="badge badge-ok">单次前向推理</span></div>
            <ul class="algo-bullets">
              <li><strong>阶段 1 → 阶段 2（权重迁移）：</strong>剥离自监督重建 Decoder，保留经过 UG-SSM 充分预训练的学生网络 <code>VSS Encoder</code>，接入对称式 VM-UNet 解码器（<code>VSSMDecoderLayer</code>）及多尺度跳跃连接。</li>
              <li><strong>阶段 2（下游微调）：</strong>分别在皮肤镜 ISIC 2017 与乳腺超声 BUSI 数据集上进行监督微调，得到各自专用权重文件 <code>isic_best_dice.pt</code> 与 <code>busi_best_dice.pt</code>。</li>
              <li><strong>阶段 3（本平台网页应用）：</strong>网页与计算服务仅加载已完成下游微调的 <code>VMUNetSegmentation</code> 权重，对新影像执行单次 FP32 前向计算输出概率与二值掩码，<strong>不执行</strong> Teacher、EMA 或课程掩码。</li>
            </ul>
          </div>
          <div class="glass-panel algo-subcard">
            <div class="panel-head"><div class="panel-title-wrap"><svg class="icon"><use href="#i-play-circle"/></svg><h2>网页端推理管线说明</h2></div></div>
            <p class="algo-prose">输入任意尺寸医学影像后，系统按训练一致口径执行 RGB 转换、双线性缩放至 256&times;256 及标准化均值归一化，经由 VM-UNet 前向计算输出 256&times;256 Sigmoid 前景概率图，支持可调阈值二值化及与 GT 真实标注的指标对比。</p>
            <div style="margin-top:14px;">
              <button type="button" class="btn btn-primary btn-sm" id="algoGotoStudioBtn">前往分割工作台体验 &rsaquo;</button>
            </div>
          </div>
        </section>
      `;
    }
    return `
      <section class="algo-detail-grid">
        <div class="glass-panel algo-subcard">
          <div class="panel-head"><div class="panel-title-wrap"><svg class="icon"><use href="#i-bar-chart"/></svg><h2>下游分割验证集指标</h2></div></div>
          <table class="algo-results-table">
            <thead>
              <tr><th>数据集</th><th>影像模态</th><th>权重文件</th><th>验证集 Dice &uarr;</th></tr>
            </thead>
            <tbody>
              <tr><td>ISIC 2017</td><td>皮肤镜</td><td><code>isic_best_dice.pt</code></td><td class="tabular"><strong>90.57%</strong></td></tr>
              <tr><td>BUSI</td><td>乳腺超声</td><td><code>busi_best_dice.pt</code></td><td class="tabular"><strong>82.85%</strong></td></tr>
            </tbody>
          </table>
          <p class="algo-table-note">上述指标为对应下游微调权重验证集最佳 Global Dice；单张影像 Dice 与 IoU 可在工作台中结合真实标注 (GT) 实时计算。</p>
        </div>
        <div class="glass-panel algo-subcard">
          <div class="panel-head"><div class="panel-title-wrap"><svg class="icon"><use href="#i-database"/></svg><h2>平台内置离线验收样例统计</h2></div></div>
          <p class="algo-prose">工作台与资源库中内置了 ISIC 2017 皮肤镜 10 例与 BUSI 乳腺超声 10 例（共 20 例含完整原图、真实标注 GT、FP32 概率矩阵及预计算产物），用于离线演示与交互验证。</p>
          <div style="display:flex;gap:10px;margin-top:14px;">
            <button type="button" class="btn btn-secondary btn-sm" data-nav="dataset-isic">浏览 ISIC 2017 样例</button>
            <button type="button" class="btn btn-secondary btn-sm" data-nav="dataset-busi">浏览 BUSI 样例</button>
          </div>
        </div>
      </section>
    `;
  }

  function renderAlgorithmPage(host, store) {
    const activeTab = store.state.algoTab || "framework";
    host.innerHTML = `
      <div class="page-fade">
        <div class="page-header">
          <span class="eyebrow-tag">UG-SSM · 医学图像分割</span>
          <div class="page-title-row">
            <h1 class="page-title">算法概述</h1>
            <p class="page-subtitle">UG-SSM：不确定性引导的自监督预训练框架，结合 Vision Mamba 的长程建模能力，提升医学图像分割的表示学习效果。</p>
          </div>
        </div>

        <nav class="algo-tabs-row" aria-label="算法模块切换">
          ${ALGO_TABS.map(
            (t) => `
            <button type="button" class="algo-tab-btn ${activeTab === t.id ? "active" : ""}" data-algo-tab="${t.id}">
              <svg class="icon"><use href="${t.icon}"/></svg>
              <span>${t.label}</span>
            </button>`
          ).join("")}
        </nav>

        <div id="algoTabContent">
          ${activeTab === "framework" ? renderFrameworkTab(store) : renderSubTabDetail(activeTab)}
        </div>
      </div>
    `;

    host.querySelectorAll("[data-algo-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        store.setState({ algoTab: btn.dataset.algoTab });
        renderAlgorithmPage(host, store);
      });
    });

    const detailModalBtn = host.querySelector("#algoOpenDetailModal");
    if (detailModalBtn) {
      detailModalBtn.addEventListener("click", () => store.openAlgoModal());
    }

    const gotoStudio = host.querySelector("#algoGotoStudioBtn");
    if (gotoStudio) {
      gotoStudio.addEventListener("click", () => store.navigate("studio"));
    }

    host.querySelectorAll("[data-nav]").forEach((btn) => {
      btn.addEventListener("click", () => store.navigate(btn.dataset.nav));
    });
  }

  LumenApp.Pages = LumenApp.Pages || {};
  LumenApp.Pages.renderAlgorithm = renderAlgorithmPage;
})(window);
