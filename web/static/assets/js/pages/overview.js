/* P01：算法概述 / 首页渲染模块 */
(function (global) {
  const LumenApp = (global.LumenApp = global.LumenApp || {});

  function ringCircumference(r) {
    return 2 * Math.PI * r;
  }

  function renderFrameworkSvg() {
    const thumbIsic = "assets/cases/isic/ISIC_0000025_original.png";
    return `
      <svg viewBox="0 0 660 284" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="UG-SSM 不确定性引导自监督预训练框架图">
        <defs>
          <linearGradient id="fwTeal" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#3175B8"/>
            <stop offset="100%" stop-color="#28949E"/>
          </linearGradient>
          <linearGradient id="fwGreen" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#208C7C"/>
            <stop offset="100%" stop-color="#39B896"/>
          </linearGradient>
          <linearGradient id="fwPurple" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#8257F5"/>
            <stop offset="100%" stop-color="#4932A8"/>
          </linearGradient>
          <marker id="arrowCyan" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#7AD4F0"/>
          </marker>
          <marker id="arrowGreen" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#42D6AC"/>
          </marker>
          <marker id="arrowPurple" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#B7A2FF"/>
          </marker>
          <marker id="arrowWarm" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#F0B96A"/>
          </marker>
          <clipPath id="clipThumbIn"><rect x="34" y="46" width="42" height="42" rx="7"/></clipPath>
          <clipPath id="clipThumbOut"><rect x="586" y="46" width="42" height="42" rx="7"/></clipPath>
          <clipPath id="clipThumbMask"><rect x="34" y="196" width="42" height="42" rx="7"/></clipPath>
        </defs>

        <!-- Teacher 分支容器 -->
        <rect x="14" y="12" width="632" height="98" rx="14" fill="rgba(26, 36, 70, 0.72)" stroke="#384976" stroke-width="1.15"/>
        <text x="32" y="33" fill="#C7D2EC" font-size="11.5" font-weight="600">Teacher · 动量教师网络</text>
        <text x="628" y="33" fill="#7D8DB2" font-size="10.5" text-anchor="end">完整影像 → 重建难度估计</text>

        <!-- 输入完整影像 x -->
        <image href="${thumbIsic}" x="34" y="46" width="42" height="42" clip-path="url(#clipThumbIn)" preserveAspectRatio="xMidYMid slice"/>
        <rect x="34" y="46" width="42" height="42" rx="7" fill="none" stroke="#58CBE8" stroke-width="1.15"/>
        <text x="55" y="102" fill="#A8B2CC" font-size="11" text-anchor="middle" font-style="italic">x</text>

        <!-- Teacher VSS Encoder -->
        <rect x="98" y="46" width="94" height="42" rx="8" fill="url(#fwTeal)"/>
        <text x="145" y="64" fill="#FFFFFF" font-size="11.5" font-weight="700" text-anchor="middle">VSS Encoder</text>
        <text x="145" y="79" fill="#DCF2FF" font-size="10" text-anchor="middle">教师特征提取</text>

        <!-- z_t 特征条 -->
        <rect x="216" y="51" width="12" height="32" rx="3" fill="#6398F5"/>
        <text x="222" y="101" fill="#B7C4E2" font-size="11" text-anchor="middle" font-style="italic">z<tspan dy="2.5" font-size="8.2" font-style="normal">t</tspan></text>

        <!-- Teacher Decoder -->
        <rect x="252" y="46" width="84" height="42" rx="8" fill="rgba(45, 58, 102, 0.9)" stroke="#4C5E91"/>
        <text x="294" y="64" fill="#F1F3FA" font-size="11" font-weight="600" text-anchor="middle">Decoder</text>
        <text x="294" y="79" fill="#A8B2CC" font-size="10" text-anchor="middle">影像重建</text>

        <!-- 重建误差 E -->
        <rect x="358" y="48" width="94" height="38" rx="8" fill="rgba(242, 107, 122, 0.18)" stroke="#E48894"/>
        <text x="405" y="64" fill="#FFD8DE" font-size="11" font-weight="600" text-anchor="middle">重建误差 E</text>
        <text x="405" y="78" fill="#F5B8C0" font-size="9.8" text-anchor="middle">不确定性 U</text>

        <!-- 课程掩码 -->
        <rect x="474" y="48" width="90" height="38" rx="8" fill="rgba(240, 185, 106, 0.18)" stroke="#E3AE68"/>
        <text x="519" y="64" fill="#FFF0D6" font-size="11" font-weight="600" text-anchor="middle">课程掩码</text>
        <text x="519" y="78" fill="#F3D19B" font-size="9.5" text-anchor="middle">Masking</text>

        <!-- 掩码输出预览 x_mask -->
        <image href="${thumbIsic}" x="586" y="46" width="42" height="42" clip-path="url(#clipThumbOut)" preserveAspectRatio="xMidYMid slice"/>
        <rect x="586" y="46" width="42" height="42" rx="7" fill="none" stroke="#B7A2FF" stroke-width="1.15"/>
        <rect x="594" y="53" width="9" height="9" fill="#10182F"/>
        <rect x="610" y="58" width="9" height="9" fill="#10182F"/>
        <rect x="598" y="70" width="9" height="9" fill="#10182F"/>
        <text x="607" y="102" fill="#B7C4E2" font-size="10.5" text-anchor="middle" font-style="italic">x<tspan dy="2.5" font-size="8" font-style="normal">mask</tspan></text>

        <!-- Teacher 单行水平主干箭头 -->
        <line x1="76" y1="67" x2="96" y2="67" stroke="#7AD4F0" stroke-width="1.45" marker-end="url(#arrowCyan)"/>
        <line x1="192" y1="67" x2="214" y2="67" stroke="#7AD4F0" stroke-width="1.45"/>
        <line x1="228" y1="67" x2="250" y2="67" stroke="#7AD4F0" stroke-width="1.45" marker-end="url(#arrowCyan)"/>
        <line x1="336" y1="67" x2="356" y2="67" stroke="#7AD4F0" stroke-width="1.45" marker-end="url(#arrowCyan)"/>
        <line x1="452" y1="67" x2="472" y2="67" stroke="#F0B96A" stroke-width="1.45" marker-end="url(#arrowWarm)"/>
        <line x1="564" y1="67" x2="584" y2="67" stroke="#F0B96A" stroke-width="1.45" marker-end="url(#arrowWarm)"/>

        <!-- 中间极简桥接层（仅 2 条垂直短线，零交叉） -->
        <line x1="138" y1="194" x2="138" y2="90" stroke="#7AD4F0" stroke-width="1.4" stroke-dasharray="4 3" marker-end="url(#arrowCyan)"/>
        <rect x="76" y="125" width="54" height="22" rx="6" fill="#17203D" stroke="#3B5185"/>
        <text x="103" y="140" fill="#7AD4F0" font-size="10.2" font-weight="600" text-anchor="middle">EMA 更新</text>

        <line x1="222" y1="106" x2="222" y2="194" stroke="#B7A2FF" stroke-width="1.4" stroke-dasharray="3 3"/>
        <rect x="164" y="122" width="116" height="28" rx="8" fill="url(#fwPurple)" stroke="#B7A2FF" stroke-width="0.9"/>
        <text x="222" y="140" fill="#FFFFFF" font-size="10.5" font-weight="600" text-anchor="middle">特征一致性 <tspan font-style="italic">L</tspan><tspan dy="2" font-size="7.8">feat</tspan></text>

        <!-- Student 分支容器 -->
        <rect x="14" y="162" width="632" height="98" rx="14" fill="rgba(26, 36, 70, 0.72)" stroke="#384976" stroke-width="1.15"/>
        <text x="32" y="183" fill="#C7D2EC" font-size="11.5" font-weight="600">Student · 学生网络</text>
        <text x="628" y="183" fill="#7D8DB2" font-size="10.5" text-anchor="end">掩码重建与语义对齐</text>

        <!-- 掩码输入 x_mask -->
        <image href="${thumbIsic}" x="34" y="196" width="42" height="42" clip-path="url(#clipThumbMask)" preserveAspectRatio="xMidYMid slice"/>
        <rect x="34" y="196" width="42" height="42" rx="7" fill="none" stroke="#B7A2FF" stroke-width="1.15"/>
        <rect x="42" y="203" width="9" height="9" fill="#10182F"/>
        <rect x="58" y="208" width="9" height="9" fill="#10182F"/>
        <rect x="46" y="220" width="9" height="9" fill="#10182F"/>
        <text x="55" y="252" fill="#B7C4E2" font-size="10.5" text-anchor="middle" font-style="italic">x<tspan dy="2.5" font-size="8" font-style="normal">mask</tspan></text>

        <!-- Student VSS Encoder -->
        <rect x="98" y="196" width="94" height="42" rx="8" fill="url(#fwGreen)"/>
        <text x="145" y="214" fill="#FFFFFF" font-size="11.5" font-weight="700" text-anchor="middle">VSS Encoder</text>
        <text x="145" y="229" fill="#DEFFF3" font-size="10" text-anchor="middle">迁移至 VM-UNet</text>

        <!-- z_s 特征条 -->
        <rect x="216" y="201" width="12" height="32" rx="3" fill="#42D6AC"/>
        <text x="222" y="251" fill="#B7C4E2" font-size="11" text-anchor="middle" font-style="italic">z<tspan dy="2.5" font-size="8.2" font-style="normal">s</tspan></text>

        <!-- Student Decoder -->
        <rect x="252" y="196" width="84" height="42" rx="8" fill="rgba(45, 58, 102, 0.9)" stroke="#4C5E91"/>
        <text x="294" y="214" fill="#F1F3FA" font-size="11" font-weight="600" text-anchor="middle">Decoder</text>
        <text x="294" y="229" fill="#A8B2CC" font-size="10" text-anchor="middle">掩码重建</text>

        <!-- L_rec -->
        <rect x="360" y="198" width="90" height="38" rx="8" fill="rgba(242, 107, 122, 0.18)" stroke="#E48894"/>
        <text x="405" y="214" fill="#FFD8DE" font-size="11" font-weight="600" text-anchor="middle">重建损失</text>
        <text x="405" y="228" fill="#F5B8C0" font-size="10" text-anchor="middle" font-style="italic">L<tspan dy="2.5" font-size="7.8" font-style="normal">rec</tspan></text>

        <!-- L_pre -->
        <rect x="476" y="198" width="152" height="38" rx="9" fill="rgba(130, 87, 245, 0.24)" stroke="#B7A2FF"/>
        <text x="552" y="221" fill="#F1F3FA" font-size="11.5" font-weight="600" text-anchor="middle"><tspan font-style="italic">L</tspan><tspan dy="2.5" font-size="8">pre</tspan><tspan dy="-2.5"> = </tspan><tspan font-style="italic">L</tspan><tspan dy="2.5" font-size="8">rec</tspan><tspan dy="-2.5"> + α</tspan><tspan font-style="italic">L</tspan><tspan dy="2.5" font-size="8">feat</tspan></text>

        <!-- Student 单行水平主干箭头 -->
        <line x1="76" y1="217" x2="96" y2="217" stroke="#42D6AC" stroke-width="1.45" marker-end="url(#arrowGreen)"/>
        <line x1="192" y1="217" x2="214" y2="217" stroke="#42D6AC" stroke-width="1.45"/>
        <line x1="228" y1="217" x2="250" y2="217" stroke="#42D6AC" stroke-width="1.45" marker-end="url(#arrowGreen)"/>
        <line x1="336" y1="217" x2="358" y2="217" stroke="#42D6AC" stroke-width="1.45" marker-end="url(#arrowGreen)"/>
        <line x1="450" y1="217" x2="474" y2="217" stroke="#B7A2FF" stroke-width="1.45" marker-end="url(#arrowPurple)"/>

        <!-- 底部简洁注记（替代绕整图的回传折线） -->
        <text x="330" y="276" fill="#7D8DB2" font-size="10.5" text-anchor="middle">梯度反向传播仅更新 Student 网络；Teacher 参数由 Student 经 EMA 动量平滑更新</text>
      </svg>
    `;
  }

  function renderOverviewPage(host, store) {
    const isicAll = store.getCasesByTask("isic");
    const busiAll = store.getCasesByTask("busi");
    const isicCount = isicAll.length;
    const busiCount = busiAll.length;
    const isicBuiltin = isicAll.filter((c) => c.source === "builtin").length;
    const busiBuiltin = busiAll.filter((c) => c.source === "builtin").length;
    const isicUser = isicCount - isicBuiltin;
    const busiUser = busiCount - busiBuiltin;
    const metricsData = {
      isicVal: 90.57,
      busiVal: 82.85,
      note: "模型微调验证集最佳 Global Dice；单张影像 Dice 与 IoU 可在工作台中结合真实标注计算。",
    };

    const r = 56;
    const circ = ringCircumference(r);
    const isicDashOffset = circ * (1 - metricsData.isicVal / 100);
    const busiDashOffset = circ * (1 - metricsData.busiVal / 100);

    host.innerHTML = `
      <div class="page-fade">
        <section class="overview-top">
          <div class="hero-left">
            <span class="eyebrow-tag">UG-SSM · UNCERTAINTY-GUIDED MAMBA</span>
            <h1 class="hero-headline">让模糊边界，<br>成为<span class="accent-text">学习线索</span>。</h1>
            <p class="hero-desc">
              UG-SSM 将自监督重建不确定性转化为表征引导线索，使模型重点感知病灶边缘的模糊与低对比区域；结合 Vision Mamba 状态空间建模捕获长程上下文，再将预训练 Student Encoder 迁移至 VM-UNet 完成下游像素级分割。
            </p>
            <div class="hero-feature-box">
              <div class="hero-feature-icon">
                <svg class="icon"><use href="#i-layers"/></svg>
              </div>
              <div>
                <strong>专注于模糊边界的辅助识别</strong>
                <span>借助重建误差不确定性与课程掩码，增强困难边界的表征一致性</span>
              </div>
            </div>
            <div class="hero-cta-row">
              <button type="button" class="btn btn-primary" data-nav="studio">
                进入分割工作台 <svg class="icon"><use href="#i-arrow-right"/></svg>
              </button>
              <button type="button" class="btn btn-secondary" data-nav="guide">
                <svg class="icon"><use href="#i-book"/></svg> 使用指南
              </button>
            </div>
          </div>

          <div class="glass-panel framework-card">
            <div class="panel-head">
              <div class="panel-title-wrap">
                <svg class="icon"><use href="#i-cpu"/></svg>
                <h2>UG-SSM 方法框架</h2>
              </div>
              <span class="badge badge-purple">自监督预训练</span>
            </div>
            <div class="framework-svg-wrap">
              ${renderFrameworkSvg()}
            </div>
            <div class="stage-strip">
              <div class="stage-pill">
                <strong>① 自监督预训练</strong>
                <span>Teacher–Student、EMA 与不确定性课程掩码</span>
              </div>
              <div class="stage-pill">
                <strong>② 下游分割微调</strong>
                <span>迁移 Student Encoder 至 VM-UNet 并微调</span>
              </div>
              <div class="stage-pill">
                <strong>③ 网页实时/演示分割</strong>
                <span>仅加载下游分割权重执行一次前向推理</span>
              </div>
            </div>
          </div>
        </section>

        <section class="overview-mid">
          <div class="glass-panel metrics-ring-card">
            <div class="panel-head">
              <div class="panel-title-wrap">
                <svg class="icon"><use href="#i-activity"/></svg>
                <h2>分割验证指标</h2>
              </div>
              <span class="badge badge-cyan">验证集 Global Dice</span>
            </div>

            <div class="ring-body">
              <div class="rings-pair">
                <div class="ring-gauge">
                  <svg viewBox="0 0 132 132">
                    <defs>
                      <linearGradient id="ringCyan" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stop-color="#58CBE8"/>
                        <stop offset="100%" stop-color="#8257F5"/>
                      </linearGradient>
                    </defs>
                    <circle class="ring-track" cx="66" cy="66" r="${r}"/>
                    <circle class="ring-progress" cx="66" cy="66" r="${r}" stroke="url(#ringCyan)"
                      stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${isicDashOffset.toFixed(1)}"/>
                  </svg>
                  <div class="ring-center">
                    <strong class="tabular">${metricsData.isicVal.toFixed(2)}%</strong>
                    <span>ISIC 2017<br>Dice</span>
                  </div>
                </div>

                <div class="ring-gauge">
                  <svg viewBox="0 0 132 132">
                    <defs>
                      <linearGradient id="ringPurp" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stop-color="#B7A2FF"/>
                        <stop offset="100%" stop-color="#8257F5"/>
                      </linearGradient>
                    </defs>
                    <circle class="ring-track" cx="66" cy="66" r="${r}"/>
                    <circle class="ring-progress" cx="66" cy="66" r="${r}" stroke="url(#ringPurp)"
                      stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${busiDashOffset.toFixed(1)}"/>
                  </svg>
                  <div class="ring-center">
                    <strong class="tabular">${metricsData.busiVal.toFixed(2)}%</strong>
                    <span>BUSI<br>Dice</span>
                  </div>
                </div>
              </div>

              <ul class="ring-points">
                <li><svg class="icon"><use href="#i-check"/></svg><span>不确定性引导的课程掩码策略</span></li>
                <li><svg class="icon"><use href="#i-check"/></svg><span>动量教师–学生自监督特征一致性</span></li>
                <li><svg class="icon"><use href="#i-check"/></svg><span>预训练编码器迁移至 VM-UNet 分割</span></li>
              </ul>
            </div>
            <div class="ring-footnote">${metricsData.note}</div>
          </div>

          <div class="glass-panel dataset-summary-card">
            <div class="panel-head">
              <div class="panel-title-wrap">
                <svg class="icon"><use href="#i-database"/></svg>
                <h2>实验数据集与内置样本</h2>
              </div>
              <button type="button" class="panel-action-link" data-nav="dataset-isic">管理数据集 &rsaquo;</button>
            </div>

            <div class="dataset-row-list">
              <button type="button" class="dataset-row-item" data-nav="dataset-isic">
                <img class="dataset-thumb" src="assets/cases/isic/ISIC_0000025_overlay.png" alt="ISIC 2017">
                <div class="dataset-row-info">
                  <strong>ISIC 2017 · 皮肤镜病灶分割</strong>
                  <span>公开数据集规模 2,750 张 · 内置 ${isicBuiltin} 例${isicUser ? ` / 导入 ${isicUser} 例` : "（含真实标注）"}</span>
                </div>
                <div class="dataset-row-count">
                  <strong class="tabular">${isicCount} 例</strong>
                  <small>可用样本</small>
                </div>
              </button>

              <button type="button" class="dataset-row-item" data-nav="dataset-busi">
                <img class="dataset-thumb" src="assets/cases/busi/benign_101_overlay.png" alt="BUSI">
                <div class="dataset-row-info">
                  <strong>BUSI · 乳腺超声病灶分割</strong>
                  <span>公开数据集规模 780 张 · 内置 ${busiBuiltin} 例${busiUser ? ` / 导入 ${busiUser} 例` : "（含真实标注）"}</span>
                </div>
                <div class="dataset-row-count">
                  <strong class="tabular">${busiCount} 例</strong>
                  <small>可用样本</small>
                </div>
              </button>
            </div>
          </div>
        </section>

        <section class="overview-bottom">
          <div class="glass-panel mechanism-card">
            <div class="panel-head">
              <div class="panel-title-wrap">
                <svg class="icon"><use href="#i-sparkles"/></svg>
                <h2>核心机制</h2>
              </div>
            </div>
            <div class="mechanism-grid">
              <div class="mech-item">
                <div class="mech-icon"><svg class="icon"><use href="#i-layers"/></svg></div>
                <strong>不确定性建模</strong>
                <span>基于 Teacher 重建误差定位困难像素</span>
              </div>
              <div class="mech-item">
                <div class="mech-icon"><svg class="icon"><use href="#i-activity"/></svg></div>
                <strong>课程式掩码</strong>
                <span>遮挡概率从均匀分布渐进聚焦至难区</span>
              </div>
              <div class="mech-item">
                <div class="mech-icon"><svg class="icon"><use href="#i-cpu"/></svg></div>
                <strong>状态空间建模</strong>
                <span>Vision Mamba / VSS 捕获长程依赖</span>
              </div>
              <div class="mech-item">
                <div class="mech-icon"><svg class="icon"><use href="#i-box"/></svg></div>
                <strong>Encoder 迁移</strong>
                <span>预训练编码器迁移至 VM-UNet 微调</span>
              </div>
            </div>
          </div>

          <div class="glass-panel abstract-card">
            <div class="panel-head">
              <div class="panel-title-wrap">
                <svg class="icon"><use href="#i-file-text"/></svg>
                <h2>方法概览</h2>
              </div>
            </div>
            <div class="abstract-body">
              <p>
                针对医学影像边界模糊、对比度低的问题，UG-SSM 在自监督预训练阶段联合重建不确定性估计、课程掩码与特征一致性约束，强化编码器对病变边缘的表示能力，并在下游仅使用迁移微调后的 VM-UNet 权重执行高效单次前向分割。
              </p>
              <button type="button" class="btn btn-secondary btn-sm" data-nav="overview">
                查看算法详情 &rsaquo;
              </button>
            </div>
          </div>
        </section>
      </div>
    `;

    host.querySelectorAll("[data-nav]").forEach((btn) => {
      btn.addEventListener("click", () => store.navigate(btn.dataset.nav));
    });

    const algoBtn = host.querySelector('[data-action="open-algo-modal"]');
    if (algoBtn) {
      algoBtn.addEventListener("click", () => store.openAlgoModal());
    }
  }

  LumenApp.renderFrameworkSvg = renderFrameworkSvg;
  LumenApp.Pages = LumenApp.Pages || {};
  LumenApp.Pages.renderOverview = renderOverviewPage;
})(window);
