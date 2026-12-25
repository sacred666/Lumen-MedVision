/* P05：分割可视化详情页（专业三栏医学影像阅片布局） */
(function (global) {
  const LumenApp = (global.LumenApp = global.LumenApp || {});

  let lastJsonBlobUrl = null;

  function revokeLastJsonUrl() {
    if (lastJsonBlobUrl) {
      URL.revokeObjectURL(lastJsonBlobUrl);
      lastJsonBlobUrl = null;
    }
  }

  /** 生成可下载的结果摘要 JSON（复用并及时释放旧 Blob URL 避免内存泄漏） */
  function buildCaseJsonUrl(c, dyn, threshold) {
    revokeLastJsonUrl();
    const useThreshold = threshold !== undefined ? Number(threshold) : c.threshold;
    const fgPx = dyn && dyn.foregroundPixels !== undefined ? dyn.foregroundPixels : c.foregroundPixels;
    const fgRatio = dyn && dyn.foregroundRatio !== undefined ? dyn.foregroundRatio : c.foregroundRatio;
    const dice = c.hasGt ? (dyn && dyn.dice !== null && dyn.dice !== undefined ? dyn.dice : c.dice) : null;
    const iou = c.hasGt ? (dyn && dyn.iou !== null && dyn.iou !== undefined ? dyn.iou : c.iou) : null;
    const payload = {
      id: c.id,
      sample_name: c.name,
      dataset: c.dataset,
      model: "VM-UNet (UG-SSM Pretrained Encoder)",
      result_source: c.resultSource,
      threshold: useThreshold,
      forward_ms: c.forwardMs,
      foreground_pixels: fgPx,
      foreground_ratio: fgRatio,
      probability_mean: c.probabilityMean,
      dice,
      iou,
      recorded_at: c.recordedAt || null,
    };
    lastJsonBlobUrl = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    return lastJsonBlobUrl;
  }

  function renderDetailPage(host, store) {
    const esc = LumenApp.escapeHtml;
    const s = store.state;
    const allCases = store.getCasesByTask(s.activeTask);
    const c = store.getActiveCase() || allCases[0];
    if (!c) return;

    const hasPred = Boolean(c.hasPrediction);
    const hasGt = Boolean(c.hasGt);
    const hasNpy = Boolean(hasPred && c.urls && c.urls.npy);
    const canDynamic = Boolean(
      hasPred && hasNpy && (global.location.protocol !== "file:" || /^(blob:|https?:)/i.test(String(c.urls.npy)))
    );
    const dyn = s.studioDynamic;

    const diceVal = hasPred && hasGt ? (dyn && dyn.dice !== null ? dyn.dice : c.dice) : null;
    const iouVal = hasPred && hasGt ? (dyn && dyn.iou !== null ? dyn.iou : c.iou) : null;
    const areaVal = hasPred ? (dyn && dyn.foregroundRatio !== undefined ? dyn.foregroundRatio : c.foregroundRatio) : null;
    const fgPixels = hasPred ? (dyn && dyn.foregroundPixels !== undefined ? dyn.foregroundPixels : c.foregroundPixels) : null;

    const jsonUrl = hasPred ? (dyn || !c.urls.summary ? buildCaseJsonUrl(c, dyn, s.threshold) : c.urls.summary) : null;
    const canCompareGt = Boolean(hasPred && hasGt && canDynamic);
    const activeMode = hasPred
      ? canCompareGt && s.detailViewMode === "overlay"
        ? "compare_gt"
        : !canCompareGt && s.detailViewMode === "compare_gt"
          ? "overlay"
          : s.detailViewMode
      : hasGt && s.detailViewMode === "gt"
        ? "gt"
        : "original";

    host.innerHTML = `
      <div class="page-fade">
        <div class="page-header" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">
          <div>
            <span class="eyebrow-tag">分割可视化详情</span>
            <div class="page-title-row">
              <h1 class="page-title">${esc(c.name)}</h1>
              <span class="badge ${c.source === "realtime" ? "badge-ok" : c.source === "builtin" ? "badge-purple" : "badge-warn"}">${esc(c.resultSource)}</span>
            </div>
          </div>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-secondary btn-sm" id="detailBackStudio">&lsaquo; 返回工作台</button>
            <button type="button" class="btn btn-ghost btn-sm" id="detailPickBtn">切换影像</button>
          </div>
        </div>

        <section class="detail-layout">
          <!-- 左栏：操作控制 -->
          <aside class="glass-panel detail-panel">
            <div class="panel-head" style="margin-bottom:4px;">
              <div class="panel-title-wrap"><svg class="icon"><use href="#i-sliders"/></svg><h3>阅片控制</h3></div>
            </div>

            <div class="sub-panel" style="padding:10px 12px;">
              <div style="font-size:11.5px;color:var(--text-muted);">当前分割网络</div>
              <strong style="display:block;margin-top:3px;font-size:13.5px;">VM-UNet (${esc(c.dataset)})</strong>
              <div style="font-size:11.5px;color:var(--text-secondary);margin-top:2px;">分辨率：${esc(c.rawSize || "—")} → 256×256</div>
            </div>

            <div>
              <div style="font-size:12px;color:var(--text-secondary);margin-bottom:8px;">显示模式</div>
              <div style="display:grid;gap:6px;">
                <button type="button" class="view-mode-btn ${activeMode === "original" ? "active" : ""}" data-detail-mode="original">原图预览</button>
                <button type="button" class="view-mode-btn ${activeMode === "split" ? "active" : ""}" data-detail-mode="split" ${!hasPred ? "disabled" : ""}>原图 / 预测对比</button>
                <button type="button" class="view-mode-btn ${activeMode === (canCompareGt ? "compare_gt" : "overlay") ? "active" : ""}" data-detail-mode="${canCompareGt ? "compare_gt" : "overlay"}" ${!hasPred ? "disabled" : ""} title="${canCompareGt ? "绿：正确重叠 (TP) / 红：误报 (FP) / 黄：漏检 (FN)" : "红色半透明病灶叠加"}">${canCompareGt ? "GT 重叠误差对照" : "分割红色叠加"}</button>
                <button type="button" class="view-mode-btn ${activeMode === "mask" ? "active" : ""}" data-detail-mode="mask" ${!hasPred ? "disabled" : ""}>二值分割掩码</button>
                <button type="button" class="view-mode-btn ${activeMode === "probability" ? "active" : ""}" data-detail-mode="probability" ${!hasPred ? "disabled" : ""}>预测概率热图</button>
                <button type="button" class="view-mode-btn ${activeMode === "gt" ? "active" : ""}" data-detail-mode="gt" ${!hasGt ? "disabled" : ""}>真实标注 (GT)</button>
              </div>
              <div class="threshold-hint" style="margin-top:6px;">${canCompareGt ? "绿：正确重叠 · 红：误报 · 黄：漏检" : "关联真实标注后可切换误差对照"}</div>
            </div>

            <div>
              <div class="threshold-control-top">
                <span>二值化阈值</span>
                <b class="tabular" id="detailThreshLabel">${Number(s.threshold).toFixed(2)}</b>
              </div>
              <input type="range" class="range-slider" id="detailThreshSlider" min="0.10" max="0.90" step="0.05" value="${s.threshold}" ${!canDynamic ? "disabled" : ""} />
            </div>

            <div>
              <div class="threshold-control-top">
                <span>叠加透明度</span>
                <b class="tabular" id="detailAlphaLabel">${Math.round(s.overlayAlpha * 100)}%</b>
              </div>
              <input type="range" class="range-slider" id="detailAlphaSlider" min="0.15" max="0.85" step="0.05" value="${s.overlayAlpha}" ${!canDynamic ? "disabled" : ""} />
              ${hasPred && !canDynamic ? `<div class="threshold-hint">离线静态模式（不支持动态阈值/透明度重算）</div>` : ""}
            </div>

            ${
              c.source !== "builtin"
                ? `<button type="button" class="btn btn-secondary btn-sm" id="detailAttachGtBtn">
                     ${hasGt ? "更新真实标注 (GT)" : "+ 导入真实标注 (GT)"}
                   </button>`
                : ""
            }
          </aside>

          <!-- 中栏：大型阅片区域 -->
          <div class="glass-panel detail-viewer-wrap">
            <div id="detailViewerMount"></div>
          </div>

          <!-- 右栏：量化指标与结果导出 -->
          <aside class="glass-panel detail-panel">
            <div class="panel-head" style="margin-bottom:4px;">
              <div class="panel-title-wrap"><svg class="icon"><use href="#i-activity"/></svg><h3>结果与导出</h3></div>
            </div>

            <div class="forward-kv-grid">
              <div class="forward-kv">
                <span>计算耗时</span>
                <strong class="tabular">${hasPred && c.forwardMs !== null ? `${c.forwardMs.toFixed(2)} ms` : "—"}</strong>
              </div>
              <div class="forward-kv">
                <span>前景面积占比</span>
                <strong class="tabular" id="detailAreaVal">${areaVal !== null ? (areaVal * 100).toFixed(2) + "%" : "—"}</strong>
              </div>
              <div class="forward-kv">
                <span>前景像素</span>
                <strong class="tabular" id="detailPxVal">${fgPixels !== null ? fgPixels.toLocaleString() : "—"}</strong>
              </div>
              <div class="forward-kv">
                <span>平均概率</span>
                <strong class="tabular">${hasPred && c.probabilityMean !== null ? c.probabilityMean.toFixed(3) : "—"}</strong>
              </div>
            </div>

            <div class="sub-panel" style="padding:12px;">
              <div class="metric-bar-row" style="margin-bottom:10px;">
                <div class="metric-bar-label"><span>Dice</span><b class="tabular" id="detailDiceVal">${diceVal !== null ? diceVal.toFixed(4) : "—"}</b></div>
                <div class="metric-bar-track"><div class="metric-bar-fill" id="detailDiceBar" style="width:${diceVal !== null ? (diceVal * 100).toFixed(1) : 0}%"></div></div>
              </div>
              <div class="metric-bar-row">
                <div class="metric-bar-label"><span>IoU</span><b class="tabular" id="detailIouVal">${iouVal !== null ? iouVal.toFixed(4) : "—"}</b></div>
                <div class="metric-bar-track"><div class="metric-bar-fill" id="detailIouBar" style="width:${iouVal !== null ? (iouVal * 100).toFixed(1) : 0}%"></div></div>
              </div>
              <p style="margin:8px 0 0;font-size:11.5px;color:var(--text-secondary);">
                ${hasGt ? (hasPred ? "已基于预测掩码与 GT 真实标注计算。" : "已关联真实标注，完成分割后自动计算指标。") : "关联真实标注后显示 Dice 与 IoU。"}
              </p>
            </div>

            <div>
              <div style="font-size:12.5px;font-weight:600;margin-bottom:8px;">导出文件</div>
              <div class="export-grid">
                <a class="btn btn-secondary btn-sm ${!c.urls?.original ? "disabled" : ""}" ${!c.urls?.original ? 'aria-disabled="true" tabindex="-1"' : ""} href="${esc(c.urls?.original || "#")}" download="${esc(c.stem)}_original.png">原图 PNG</a>
                <a class="btn btn-primary btn-sm ${!hasPred ? "disabled" : ""}" ${!hasPred ? 'aria-disabled="true" tabindex="-1"' : ""} href="${esc(hasPred ? c.urls.overlay : "#")}" download="${esc(c.stem)}_overlay.png">叠加图 PNG</a>
                <a class="btn btn-secondary btn-sm ${!hasPred ? "disabled" : ""}" ${!hasPred ? 'aria-disabled="true" tabindex="-1"' : ""} href="${esc(hasPred ? c.urls.mask : "#")}" download="${esc(c.stem)}_mask.png">二值掩码 PNG</a>
                <a class="btn btn-secondary btn-sm ${!hasPred ? "disabled" : ""}" ${!hasPred ? 'aria-disabled="true" tabindex="-1"' : ""} href="${esc(hasPred ? c.urls.probability : "#")}" download="${esc(c.stem)}_probability.png">概率图 PNG</a>
                <a class="btn btn-secondary btn-sm ${!hasNpy ? "disabled" : ""}" ${!hasNpy ? 'aria-disabled="true" tabindex="-1"' : ""} href="${esc(hasNpy ? c.urls.npy : "#")}" download="${esc(c.stem)}_prob.npy" title="${hasNpy ? "导出 FP32 原始概率矩阵" : "无真实概率矩阵"}">概率矩阵 .npy</a>
                <a class="btn btn-secondary btn-sm ${!hasPred ? "disabled" : ""}" id="detailJsonLink" ${!hasPred ? 'aria-disabled="true" tabindex="-1"' : ""} href="${esc(jsonUrl || "#")}" download="${esc(c.stem)}_summary.json">结果记录 .json</a>
              </div>
              ${!hasPred ? `<p style="margin:8px 0 0;font-size:11.5px;color:var(--status-warn);">当前病例尚未运行分割，已禁用预测产物导出。</p>` : ""}
            </div>
          </aside>
        </section>
      </div>
    `;

    // 处理 disabled <a> 标签点击拦截
    host.querySelectorAll("a.disabled").forEach((a) => {
      a.addEventListener("click", (e) => e.preventDefault());
    });

    const viewer = LumenApp.Viewer.createViewer(host.querySelector("#detailViewerMount"));
    viewer.setMode(activeMode);
    viewer.setCase(c, dyn);

    const threshSlider = host.querySelector("#detailThreshSlider");
    const alphaSlider = host.querySelector("#detailAlphaSlider");
    LumenApp.syncSliderBg(threshSlider);
    LumenApp.syncSliderBg(alphaSlider);

    async function refreshDynamic() {
      if (!canDynamic) return;
      const probMatrix = await LumenApp.MatrixEngine.loadProbabilityMatrix(c.urls.npy);
      if (!probMatrix) return;
      const recomputed = await LumenApp.MatrixEngine.recomputeWithThreshold({
        probMatrix,
        threshold: store.state.threshold,
        gtUrl: c.urls.gt,
      });
      if (!recomputed) return;
      const nextDyn = { probMatrix, ...recomputed, alpha: store.state.overlayAlpha };
      store.setState({ studioDynamic: nextDyn });
      viewer.setDynamic(nextDyn);
      if (recomputed.dice !== null) {
        host.querySelector("#detailDiceVal").textContent = recomputed.dice.toFixed(4);
        host.querySelector("#detailDiceBar").style.width = `${(recomputed.dice * 100).toFixed(1)}%`;
        host.querySelector("#detailIouVal").textContent = recomputed.iou.toFixed(4);
        host.querySelector("#detailIouBar").style.width = `${(recomputed.iou * 100).toFixed(1)}%`;
      }
      host.querySelector("#detailAreaVal").textContent = `${(recomputed.foregroundRatio * 100).toFixed(2)}%`;
      host.querySelector("#detailPxVal").textContent = recomputed.foregroundPixels.toLocaleString();
      const jsonLink = host.querySelector("#detailJsonLink");
      if (jsonLink && hasPred) {
        jsonLink.href = buildCaseJsonUrl(c, nextDyn, store.state.threshold);
      }
    }

    threshSlider.addEventListener("input", (e) => {
      if (!canDynamic) return;
      const val = Number(e.target.value);
      LumenApp.syncSliderBg(threshSlider);
      host.querySelector("#detailThreshLabel").textContent = val.toFixed(2);
      store.setState({ threshold: val });
      refreshDynamic();
    });

    alphaSlider.addEventListener("input", (e) => {
      if (!canDynamic) return;
      const val = Number(e.target.value);
      LumenApp.syncSliderBg(alphaSlider);
      host.querySelector("#detailAlphaLabel").textContent = `${Math.round(val * 100)}%`;
      store.setState({ overlayAlpha: val });
      if (store.state.studioDynamic) {
        const nextDyn = { ...store.state.studioDynamic, alpha: val };
        store.setState({ studioDynamic: nextDyn });
        viewer.setDynamic(nextDyn);
      } else {
        refreshDynamic();
      }
    });

    host.querySelectorAll("[data-detail-mode]").forEach((b) =>
      b.addEventListener("click", () => {
        const m = b.dataset.detailMode;
        store.setState({ detailViewMode: m });
        host.querySelectorAll("[data-detail-mode]").forEach((x) => x.classList.toggle("active", x === b));
        viewer.setMode(m);
      })
    );

    host.querySelector("#detailBackStudio").addEventListener("click", () => store.navigate("studio"));
    host.querySelector("#detailPickBtn").addEventListener("click", () => store.openCasePickerModal(c.task));
    const gtBtn = host.querySelector("#detailAttachGtBtn");
    if (gtBtn) gtBtn.addEventListener("click", () => store.openAttachGtPicker(c.id));
  }

  LumenApp.Pages = LumenApp.Pages || {};
  LumenApp.Pages.renderDetail = renderDetailPage;
})(window);
