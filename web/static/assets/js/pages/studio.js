/* P02：分割工作台渲染与交互模块 */
(function (global) {
  const LumenApp = (global.LumenApp = global.LumenApp || {});

  function renderStudioPage(host, store) {
    const esc = LumenApp.escapeHtml || ((v) => String(v || ""));
    const s = store.state;
    const task = s.activeTask;
    const isicCases = store.getCasesByTask("isic");
    const busiCases = store.getCasesByTask("busi");
    const totalCount = isicCases.length + busiCases.length;

    const currentCase = store.getActiveCase() || isicCases[1] || isicCases[0];
    const hasPred = Boolean(currentCase && currentCase.hasPrediction);
    const hasGt = Boolean(currentCase && currentCase.hasGt);
    const canDynamicThreshold = Boolean(
      hasPred &&
      currentCase.urls &&
      currentCase.urls.npy &&
      (global.location.protocol !== "file:" || /^(blob:|https?:)/i.test(String(currentCase.urls.npy)))
    );
    const canCompareGt = Boolean(hasPred && hasGt && canDynamicThreshold);
    const effectiveStudioMode = !hasPred
      ? (hasGt && s.studioViewMode === "gt" ? "gt" : "original")
      : canCompareGt && s.studioViewMode === "overlay"
        ? "compare_gt"
        : !canCompareGt && s.studioViewMode === "compare_gt"
          ? "overlay"
          : s.studioViewMode;

    // 运行环境真实状态判定（未连接时不虚构硬件信息）
    const env = s.envStatus;
    const mode = s.runtime.mode;
    const isServiceOnline = mode !== "offline" && env.connected && env.ready;
    const modelLoaded = isServiceOnline && Boolean(env.modelsLoaded && env.modelsLoaded[task]);

    let weightBadgeHtml = `<span class="badge badge-warn">未加载（离线演示）</span>`;
    if (mode !== "offline") {
      if (!env.connected) {
        weightBadgeHtml = `<span class="badge badge-warn">待连接</span>`;
      } else if (modelLoaded) {
        weightBadgeHtml = `<span class="badge badge-ok">已加载</span>`;
      } else if (env.weights && env.weights[task]) {
        weightBadgeHtml = `<button type="button" class="btn btn-secondary btn-sm" id="studioPreloadBtn" title="提前加载权重到显存">加载权重</button>`;
      } else {
        weightBadgeHtml = `<span class="badge badge-warn">未检测到权重</span>`;
      }
    }

    let envBadgeHtml = `<span class="badge badge-warn">离线演示</span>`;
    if (mode !== "offline") {
      envBadgeHtml = isServiceOnline
        ? `<span class="badge badge-ok">服务已连接</span>`
        : `<span class="badge badge-warn">未连接</span>`;
    }

    // 计算当前选定病例的前向指标展示（严禁虚构 Dice/IoU/耗时）
    const dyn = s.studioDynamic;
    const showDice = hasPred && hasGt ? (dyn && dyn.dice !== null ? dyn.dice : currentCase.dice) : null;
    const showIou = hasPred && hasGt ? (dyn && dyn.iou !== null ? dyn.iou : currentCase.iou) : null;
    const showArea = hasPred ? (dyn && dyn.foregroundRatio !== undefined ? dyn.foregroundRatio : currentCase.foregroundRatio) : null;
    const showMean = hasPred ? currentCase.probabilityMean : null;
    const showMs = hasPred ? currentCase.forwardMs : null;

    let timeLabel = "耗时 —";
    if (hasPred && showMs !== null && showMs !== undefined) {
      timeLabel = currentCase.source === "realtime"
        ? `耗时 ${Number(showMs).toFixed(2)} ms · 本次前向`
        : `耗时 ${Number(showMs).toFixed(2)} ms · 历史记录`;
    }

    const canRunRealtime = Boolean(currentCase && mode !== "offline" && isServiceOnline);
    const runDisabled = !canRunRealtime || s.inferLoading;

    const isicUserCnt = isicCases.filter((c) => c.source === "user" || c.source === "realtime").length;
    const busiUserCnt = busiCases.filter((c) => c.source === "user" || c.source === "realtime").length;
    const isicBuiltinCnt = isicCases.length - isicUserCnt;
    const busiBuiltinCnt = busiCases.length - busiUserCnt;
    const isicGtCnt = isicCases.filter((c) => c.hasGt).length;
    const busiGtCnt = busiCases.filter((c) => c.hasGt).length;

    const recentList = store.getRecentDisplayRecords().slice(0, 3);

    host.innerHTML = `
      <div class="page-fade">
        <div class="page-header">
          <span class="eyebrow-tag">UG-SSM · 医学图像分割</span>
          <div class="page-title-row">
            <h1 class="page-title">分割工作台</h1>
            <p class="page-subtitle">基于 UG-SSM 预训练 Encoder 迁移的 VM-UNet 下游分割网络，管理影像资源、配置运行环境并执行单次前向分割。</p>
          </div>
        </div>

        <!-- 第一行：模型与权重 + 运行环境 -->
        <section class="studio-top-row">
          <div class="glass-panel studio-card">
            <div class="panel-head">
              <div class="panel-title-wrap">
                <svg class="icon"><use href="#i-box"/></svg>
                <h2>模型与权重</h2>
              </div>
              <span class="badge badge-muted">FP32</span>
            </div>

            <div class="model-status-box">
              <div class="model-box-left">
                <div class="model-hex-icon"><svg class="icon"><use href="#i-layers"/></svg></div>
                <div>
                  <strong>VM-UNet 网络</strong>
                  <small>UG-SSM 预训练 Encoder 迁移 · ${task === "isic" ? "isic_best_dice.pt" : "busi_best_dice.pt"}</small>
                </div>
              </div>
              ${weightBadgeHtml}
            </div>

            <div class="model-task-switch" role="group" aria-label="选择任务权重">
              <button type="button" class="task-chip ${task === "isic" ? "active" : ""}" data-studio-task="isic">
                <span>ISIC 2017 · 皮肤镜权重</span>
                <span>${task === "isic" ? "当前" : "切换"}</span>
              </button>
              <button type="button" class="task-chip ${task === "busi" ? "active" : ""}" data-studio-task="busi">
                <span>BUSI · 乳腺超声权重</span>
                <span>${task === "busi" ? "当前" : "切换"}</span>
              </button>
            </div>
          </div>

          <div class="glass-panel studio-card">
            <div class="panel-head">
              <div class="panel-title-wrap">
                <svg class="icon"><use href="#i-monitor"/></svg>
                <h2>运行环境</h2>
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                <div class="mode-switcher" role="group" aria-label="运行模式">
                  <button type="button" class="${mode === "offline" ? "active" : ""}" data-runtime-mode="offline">离线演示</button>
                  <button type="button" class="${mode === "local" ? "active" : ""}" data-runtime-mode="local">本地 GPU</button>
                  <button type="button" class="${mode === "remote" ? "active" : ""}" data-runtime-mode="remote">远程 GPU</button>
                </div>
                ${envBadgeHtml}
              </div>
            </div>

            <div class="env-grid">
              <div class="env-cell">
                <div class="env-cell-head"><span>计算服务</span><span>${mode === "offline" ? "静态" : env.connected ? "在线" : "离线"}</span></div>
                <strong>${mode === "offline" ? "离线演示模式" : env.connected ? "已连接" : "未连接"}</strong>
              </div>
              <div class="env-cell">
                <div class="env-cell-head"><span>GPU 设备</span><span class="tabular">${env.vram && env.vram !== "未检测" ? esc(env.vram) : (env.cuda ? "CUDA" : "—")}</span></div>
                <strong title="${esc(env.device)}">${mode === "offline" ? "未检测（离线）" : esc(env.device)}</strong>
              </div>
              <div class="env-cell">
                <div class="env-cell-head"><span>运行框架</span><span>${env.cudaVersion && env.cudaVersion !== "—" ? `CUDA ${esc(env.cudaVersion)}` : "—"}</span></div>
                <strong>${mode === "offline" ? "未连接" : esc(env.framework)}</strong>
              </div>
            </div>

            ${
              mode === "offline"
                ? `<div class="env-endpoint-bar">
                     <span style="flex:1;min-width:0;">当前使用本地内置真实病例演示，可自动探测已启动的 GPU 服务。</span>
                     <button type="button" class="btn btn-secondary btn-sm" id="studioAutoDetectBtn" style="flex:0 0 auto;">自动检测服务</button>
                   </div>`
                : `<div class="env-endpoint-bar">
                     <span style="flex:0 0 auto;">服务地址</span>
                     <input type="text" class="field-input" id="studioEndpointInput" style="height:30px;font-size:12px;"
                       value="${esc(mode === "local" ? s.runtime.localUrl : s.runtime.remoteUrl)}"
                       placeholder="留空自动探测（如 http://127.0.0.1:18765 或 8010）" />
                     <button type="button" class="btn btn-secondary btn-sm" id="studioTestConnBtn">检测连接</button>
                   </div>
                   ${
                     !isServiceOnline
                       ? `<div class="env-endpoint-hint">${
                            mode === "remote"
                              ? "远程 GPU 请先运行 .\\web\\open-remote-gpu.ps1 或在 VS Code 转发远端 8000 端口，再点「检测连接」。"
                              : "本地 GPU 请先运行 uvicorn 启动计算服务（默认端口 8010），再点「检测连接」。"
                          }</div>`
                       : ""
                   }`
            }
          </div>
        </section>

        <!-- 第二行：数据集管理 + 单次分割可视化 -->
        <section class="studio-main-row">
          <aside class="glass-panel studio-card">
            <div class="panel-head">
              <div class="panel-title-wrap">
                <svg class="icon"><use href="#i-database"/></svg>
                <h2>数据集管理</h2>
              </div>
              <button type="button" class="panel-action-link" data-nav="dataset-${task}">共 ${totalCount} 张 &rsaquo;</button>
            </div>

            <div class="dataset-manage-list">
              <div class="dataset-manage-item ${task === "isic" ? "active" : ""}" data-studio-task="isic">
                <img src="assets/cases/isic/ISIC_0000025_overlay.png" alt="ISIC 2017">
                <div class="dataset-manage-meta">
                  <strong>ISIC 2017</strong>
                  <span class="tabular">内置${isicBuiltinCnt} / 导入${isicUserCnt} / GT${isicGtCnt}</span>
                </div>
                <div class="dataset-manage-right">
                  <strong class="tabular">${isicCases.length} 张</strong>
                  <button type="button" data-nav="dataset-isic">浏览 &rsaquo;</button>
                </div>
              </div>

              <div class="dataset-manage-item ${task === "busi" ? "active" : ""}" data-studio-task="busi">
                <img src="assets/cases/busi/benign_101_overlay.png" alt="BUSI">
                <div class="dataset-manage-meta">
                  <strong>BUSI</strong>
                  <span class="tabular">内置${busiBuiltinCnt} / 导入${busiUserCnt} / GT${busiGtCnt}</span>
                </div>
                <div class="dataset-manage-right">
                  <strong class="tabular">${busiCases.length} 张</strong>
                  <button type="button" data-nav="dataset-busi">浏览 &rsaquo;</button>
                </div>
              </div>
            </div>

            <button type="button" class="btn btn-secondary expand-dataset-btn" id="studioImportBtn">
              <svg class="icon"><use href="#i-plus"/></svg> 扩充数据集（导入影像 / 标注）
            </button>

            <div class="dataset-mini-stats">
              <span>当前病例：<strong>${currentCase ? esc(currentCase.name) : "无"}</strong></span>
              <span>来源：${currentCase ? (currentCase.source === "builtin" ? "内置样例" : currentCase.source === "realtime" ? "本次实时推理" : "本地导入") : "—"}</span>
            </div>
          </aside>

          <!-- 右侧：单次分割可视化 -->
          <div class="glass-panel single-infer-card">
            <div class="single-infer-header">
              <div>
                <div class="panel-title-wrap">
                  <svg class="icon"><use href="#i-play-circle"/></svg>
                  <h2>单次分割可视化</h2>
                </div>
                <p>调用已加载的 VM-UNet 权重执行单次前向分割。</p>
              </div>
              <div class="single-infer-actions">
                <button type="button" class="btn btn-ghost btn-sm" id="studioPickCaseBtn">从资源库选图</button>
                <button type="button" class="btn btn-secondary btn-sm" id="studioQuickUploadBtn">
                  <svg class="icon"><use href="#i-upload"/></svg> 导入图像
                </button>
                <button type="button" class="btn btn-primary btn-sm" id="studioRunBtn" ${runDisabled ? "disabled" : ""}
                  title="${!canRunRealtime ? "请切换至本地/远程 GPU 并连接计算服务后再执行实时分割" : "执行单次前向分割"}">
                  <svg class="icon"><use href="#i-play"/></svg> ${s.inferLoading ? "分割计算中…" : "开始分割"}
                </button>
              </div>
            </div>

            <div class="single-infer-body">
              <!-- 左列视图与阈值控件 -->
              <div class="viewer-side-controls">
                <button type="button" class="view-mode-btn ${effectiveStudioMode === "original" ? "active" : ""}" data-view-mode="original">
                  <svg class="icon"><use href="#i-monitor"/></svg> 原图预览
                </button>
                <button type="button" class="view-mode-btn ${effectiveStudioMode === "split" ? "active" : ""}" data-view-mode="split" ${!hasPred ? "disabled" : ""}>
                  <svg class="icon"><use href="#i-compare"/></svg> 结果对比
                </button>
                <button type="button" class="view-mode-btn ${effectiveStudioMode === "mask" ? "active" : ""}" data-view-mode="mask" ${!hasPred ? "disabled" : ""}>
                  <svg class="icon"><use href="#i-grid"/></svg> 分割掩码
                </button>
                <button type="button" class="view-mode-btn ${effectiveStudioMode === (canCompareGt ? "compare_gt" : "overlay") ? "active" : ""}" data-view-mode="${canCompareGt ? "compare_gt" : "overlay"}" ${!hasPred ? "disabled" : ""} title="${canCompareGt ? "绿：正确重叠 (TP) / 红：误报 (FP) / 黄：漏检 (FN)" : "红色半透明病灶叠加"}">
                  <svg class="icon"><use href="#i-layers"/></svg> ${canCompareGt ? "误差对照" : "叠加显示"}
                </button>
                <button type="button" class="view-mode-btn ${effectiveStudioMode === "probability" ? "active" : ""}" data-view-mode="probability" ${!hasPred ? "disabled" : ""}>
                  <svg class="icon"><use href="#i-activity"/></svg> 概率热图
                </button>
                <button type="button" class="view-mode-btn ${effectiveStudioMode === "gt" ? "active" : ""}" data-view-mode="gt" ${!hasGt ? "disabled" : ""}>
                  <svg class="icon"><use href="#i-check"/></svg> 真实标注
                </button>

                <div class="threshold-control-box">
                  <div class="threshold-control-top">
                    <span>二值化阈值</span>
                    <b class="tabular" id="studioThreshVal">${Number(s.threshold).toFixed(2)}</b>
                  </div>
                  <input type="range" class="range-slider" id="studioThreshSlider" min="0.10" max="0.90" step="0.05" value="${s.threshold}" ${hasPred && !canDynamicThreshold ? "disabled" : ""} />
                  ${hasPred && !canDynamicThreshold ? `<div class="threshold-hint">离线静态模式（固定 0.50 结果）</div>` : ""}
                </div>

                <button type="button" class="btn btn-secondary btn-sm" id="studioOpenDetailBtn">
                  查看可视化详情 &rsaquo;
                </button>
              </div>

              <!-- 中央医学影像阅片器挂载位 -->
              <div id="studioViewerMount"></div>

              <!-- 右侧本次前向结果指标 -->
              <div class="forward-metrics-box">
                <div class="forward-head">
                  <strong>本次前向结果</strong>
                  <span class="forward-time-pill tabular" title="${timeLabel}">${timeLabel}</span>
                </div>

                <div class="metric-bar-row">
                  <div class="metric-bar-label">
                    <span>Dice</span>
                    <b class="tabular" id="studioDiceVal">${showDice !== null ? showDice.toFixed(4) : "—"}</b>
                  </div>
                  <div class="metric-bar-track">
                    <div class="metric-bar-fill" id="studioDiceBar" style="width:${showDice !== null ? (showDice * 100).toFixed(1) : 0}%"></div>
                  </div>
                </div>

                <div class="metric-bar-row">
                  <div class="metric-bar-label">
                    <span>IoU</span>
                    <b class="tabular" id="studioIouVal">${showIou !== null ? showIou.toFixed(4) : "—"}</b>
                  </div>
                  <div class="metric-bar-track">
                    <div class="metric-bar-fill" id="studioIouBar" style="width:${showIou !== null ? (showIou * 100).toFixed(1) : 0}%"></div>
                  </div>
                </div>

                <div class="forward-kv-grid">
                  <div class="forward-kv">
                    <span>前景面积占比</span>
                    <strong class="tabular" id="studioAreaVal">${showArea !== null ? (showArea * 100).toFixed(2) + "%" : "—"}</strong>
                  </div>
                  <div class="forward-kv">
                    <span>平均预测概率</span>
                    <strong class="tabular">${showMean !== null ? showMean.toFixed(3) : "—"}</strong>
                  </div>
                </div>

                <p class="forward-note">
                  ${
                    !hasPred
                      ? "尚未执行前向分割；连接计算服务后点击「开始分割」即可获取结果。"
                      : hasGt
                        ? `与真实标注 (GT) 对比计算。来源：${esc(currentCase.resultSource)}。`
                        : "关联真实标注后显示 Dice 与 IoU。"
                  }
                </p>
              </div>
            </div>
          </div>
        </section>

        <!-- 第三行：最近可视化记录 -->
        <section class="glass-panel recent-records-card">
          <div class="panel-head">
            <div class="panel-title-wrap">
              <svg class="icon"><use href="#i-clock"/></svg>
              <h2>最近可视化记录</h2>
            </div>
            <button type="button" class="panel-action-link" data-nav="history">更多记录 &rsaquo;</button>
          </div>

          <div class="recent-grid">
            ${recentList
              .map(
                (rec) => `
              <button type="button" class="record-card ${currentCase && currentCase.id === rec.id ? "active" : ""}" data-open-record="${esc(rec.id)}">
                <img src="${esc((rec.urls && (rec.urls.overlay || rec.urls.original)) || "")}" alt="${esc(rec.name)}" />
                <div class="record-card-info">
                  <strong title="${esc(rec.name)}">${esc(rec.name)}</strong>
                  <small>${esc(rec.dataset)} · ${esc(rec.recordedAt || "已验收记录")} · ${rec.source === "builtin" ? "离线样例" : rec.source === "realtime" ? "实时推理" : "本地导入"}</small>
                  <span class="record-metric-pill tabular">
                    ${rec.hasGt && rec.dice !== null ? `Dice ${rec.dice.toFixed(4)} · IoU ${rec.iou.toFixed(4)}` : rec.hasPrediction ? `前景 ${(rec.foregroundRatio * 100).toFixed(1)}%` : "待分割"}
                  </span>
                </div>
              </button>`
              )
              .join("")}
          </div>
        </section>
      </div>
    `;

    // 挂载医学影像阅片器
    const viewerMount = host.querySelector("#studioViewerMount");
    const viewer = LumenApp.Viewer.createViewer(viewerMount);
    viewer.setMode(effectiveStudioMode);
    viewer.setCase(currentCase, dyn);

    // 同步滑块渐变背景
    const threshSlider = host.querySelector("#studioThreshSlider");
    LumenApp.syncSliderBg(threshSlider);

    // 阈值动态调整：对于支持读取 .npy 的病例（HTTP 环境或实时响应），实时重算掩码及 Dice/IoU
    threshSlider.addEventListener("input", async (e) => {
      const val = Number(e.target.value);
      LumenApp.syncSliderBg(e.target);
      host.querySelector("#studioThreshVal").textContent = val.toFixed(2);
      store.setState({ threshold: val });
      if (canDynamicThreshold && currentCase.urls && currentCase.urls.npy) {
        const probMatrix = await LumenApp.MatrixEngine.loadProbabilityMatrix(currentCase.urls.npy);
        if (probMatrix) {
          const recomputed = await LumenApp.MatrixEngine.recomputeWithThreshold({
            probMatrix,
            threshold: val,
            gtUrl: currentCase.urls.gt,
          });
          if (recomputed) {
            store.setState({ studioDynamic: { probMatrix, ...recomputed, alpha: s.overlayAlpha } });
            viewer.setDynamic({ probMatrix, ...recomputed, alpha: s.overlayAlpha });
            if (recomputed.dice !== null) {
              host.querySelector("#studioDiceVal").textContent = recomputed.dice.toFixed(4);
              host.querySelector("#studioDiceBar").style.width = `${(recomputed.dice * 100).toFixed(1)}%`;
              host.querySelector("#studioIouVal").textContent = recomputed.iou.toFixed(4);
              host.querySelector("#studioIouBar").style.width = `${(recomputed.iou * 100).toFixed(1)}%`;
            }
            host.querySelector("#studioAreaVal").textContent = `${(recomputed.foregroundRatio * 100).toFixed(2)}%`;
          }
        }
      }
    });

    // 任务切换
    host.querySelectorAll("[data-studio-task]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        if (e.target.closest("[data-nav]")) return;
        const nextTask = btn.dataset.studioTask;
        store.selectTaskAndDefaultCase(nextTask);
      });
    });

    // 视图切换
    host.querySelectorAll("[data-view-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextMode = btn.dataset.viewMode;
        store.setState({ studioViewMode: nextMode });
        host.querySelectorAll("[data-view-mode]").forEach((b) => b.classList.toggle("active", b === btn));
        viewer.setMode(nextMode);
      });
    });

    // 运行模式切换
    host.querySelectorAll("[data-runtime-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        store.switchRuntimeMode(btn.dataset.runtimeMode);
      });
    });

    const preloadBtn = host.querySelector("#studioPreloadBtn");
    if (preloadBtn) {
      preloadBtn.addEventListener("click", async () => {
        preloadBtn.disabled = true;
        preloadBtn.textContent = "加载中…";
        try {
          const ok = await LumenApp.ApiClient.preloadModel(s.runtime, task);
          if (ok) {
            store.showToast(`${task === "isic" ? "ISIC 2017" : "BUSI"} 权重已加载至显存`);
            store.refreshEnvironment(true);
          } else {
            store.showToast("权重加载失败，请检查计算服务状态");
            preloadBtn.disabled = false;
            preloadBtn.textContent = "加载权重";
          }
        } catch (_) {
          preloadBtn.disabled = false;
          preloadBtn.textContent = "加载权重";
        }
      });
    }

    const autoDetectBtn = host.querySelector("#studioAutoDetectBtn");
    if (autoDetectBtn) {
      autoDetectBtn.addEventListener("click", () => {
        autoDetectBtn.disabled = true;
        autoDetectBtn.textContent = "探测中…";
        store.refreshEnvironment(false, true).finally(() => {
          if (document.body.contains(autoDetectBtn)) {
            autoDetectBtn.disabled = false;
            autoDetectBtn.textContent = "自动检测服务";
          }
        });
      });
    }

    const testBtn = host.querySelector("#studioTestConnBtn");
    if (testBtn) {
      testBtn.addEventListener("click", () => {
        const url = host.querySelector("#studioEndpointInput").value.trim();
        store.updateRuntimeEndpoint(mode, url);
      });
    }

    // 跳转子页面与弹窗动作
    host.querySelectorAll("[data-nav]").forEach((btn) => {
      btn.addEventListener("click", () => store.navigate(btn.dataset.nav));
    });

    host.querySelector("#studioImportBtn").addEventListener("click", () => store.openImportModal(task));
    host.querySelector("#studioQuickUploadBtn").addEventListener("click", () => store.openImportModal(task, true));
    host.querySelector("#studioPickCaseBtn").addEventListener("click", () => store.openCasePickerModal(task));
    host.querySelector("#studioOpenDetailBtn").addEventListener("click", () => store.navigate("detail"));

    const runBtn = host.querySelector("#studioRunBtn");
    if (runBtn) {
      runBtn.addEventListener("click", () => store.executeRealtimeSegmentation());
    }

    host.querySelectorAll("[data-open-record]").forEach((btn) => {
      btn.addEventListener("click", () => {
        store.selectCaseById(btn.dataset.openRecord);
      });
    });
  }

  LumenApp.Pages = LumenApp.Pages || {};
  LumenApp.Pages.renderStudio = renderStudioPage;
})(window);
