/* 可复用医学影像阅片组件（拖动对比线、2x 局部放大、多视图切换及动态叠加） */
(function (global) {
  const LumenApp = (global.LumenApp = global.LumenApp || {});

  function bindSplitPointer(frameEl, onSplitChange, onFirstDrag) {
    let dragging = false;
    const update = (e) => {
      const rect = frameEl.getBoundingClientRect();
      if (!rect.width) return;
      const pct = Math.max(5, Math.min(95, ((e.clientX - rect.left) / rect.width) * 100));
      onSplitChange(pct);
    };
    frameEl.addEventListener("pointerdown", (e) => {
      if (!frameEl.classList.contains("is-split")) return;
      dragging = true;
      frameEl.setPointerCapture(e.pointerId);
      if (onFirstDrag) onFirstDrag();
      update(e);
    });
    frameEl.addEventListener("pointermove", (e) => {
      if (dragging) update(e);
    });
    const end = (e) => {
      if (!dragging) return;
      dragging = false;
      try { frameEl.releasePointerCapture(e.pointerId); } catch (_) {}
    };
    frameEl.addEventListener("pointerup", end);
    frameEl.addEventListener("pointercancel", end);
  }

  /**
   * 挂载一个医学影像阅片器实例
   * @param {HTMLElement} container
   * @param {Object} opts { showControlsBar: boolean, onZoomChange?: fn }
   */
  function createViewer(container, opts = {}) {
    let splitPct = 50;
    let hasDraggedSplit = false;
    let zoomed = false;
    let currentMode = "split"; // split | overlay | mask | probability | original | gt | compare_gt
    let currentCase = null;
    let dynamicState = { probMatrix: null, predMask: null, alpha: 0.45 };

    container.innerHTML = `
      <div class="medical-viewer">
        <div class="viewer-canvas-wrap">
          <div class="viewer-frame is-split" data-el="frame" tabindex="0" role="slider" aria-label="原图与分割结果对比滑块" aria-valuemin="5" aria-valuemax="95" aria-valuenow="50">
            <img data-el="baseImg" alt="医学影像底层" />
            <img data-el="topImg" class="viewer-overlay-layer" alt="分割叠加层" />
            <canvas data-el="dynCanvas" hidden></canvas>
            <span class="viewer-corner-tag left" data-el="leftTag">原图</span>
            <span class="viewer-corner-tag right" data-el="rightTag">分割结果</span>
            <div class="viewer-drag-hint" data-el="dragHint" hidden>
              <svg class="icon"><use href="#i-compare"/></svg>
              <span>左右拖动对比原图与结果</span>
            </div>
            <div class="viewer-colorbar" data-el="colorbar" hidden><span>0.0</span><i></i><span>1.0</span></div>
            <div class="viewer-split-line" data-el="splitLine">
              <span class="viewer-split-knob" title="左右拖动对比原图与分割结果">
                <svg class="icon"><use href="#i-compare"/></svg>
              </span>
            </div>
          </div>
        </div>
        <div class="viewer-bottom-bar">
          <div class="viewer-status-meta">
            <span class="viewer-status-name" data-el="statusName">—</span>
            <span class="viewer-status-size tabular" data-el="statusSize">· 256×256</span>
          </div>
          <div class="viewer-bottom-tools">
            <button type="button" class="btn btn-ghost btn-sm" data-el="zoomBtn">2× 放大</button>
            <button type="button" class="btn btn-ghost btn-sm" data-el="resetBtn">重置视图</button>
          </div>
        </div>
      </div>
    `;

    const el = (name) => container.querySelector(`[data-el="${name}"]`);
    const frame = el("frame");
    const baseImg = el("baseImg");
    const topImg = el("topImg");
    const dynCanvas = el("dynCanvas");
    const leftTag = el("leftTag");
    const rightTag = el("rightTag");
    const dragHint = el("dragHint");
    const colorbar = el("colorbar");
    const splitLine = el("splitLine");
    const statusName = el("statusName");
    const statusSize = el("statusSize");
    const zoomBtn = el("zoomBtn");
    const resetBtn = el("resetBtn");

    function hideDragHint() {
      hasDraggedSplit = true;
      if (dragHint) dragHint.classList.add("is-hidden");
    }

    function applySplit(pct) {
      const clamped = Math.max(5, Math.min(95, pct));
      splitPct = clamped;
      topImg.style.clipPath = `inset(0 0 0 ${clamped}%)`;
      dynCanvas.style.clipPath = `inset(0 0 0 ${clamped}%)`;
      splitLine.style.left = `${clamped}%`;
      frame.setAttribute("aria-valuenow", String(Math.round(clamped)));
      leftTag.style.opacity = clamped < 22 ? "0.25" : "1";
      rightTag.style.opacity = clamped > 78 ? "0.25" : "1";
    }

    bindSplitPointer(frame, applySplit, hideDragHint);

    // 键盘左右方向键支持微调对比分割线（无障碍操作）
    frame.addEventListener("keydown", (e) => {
      if (!frame.classList.contains("is-split")) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        hideDragHint();
        applySplit(Math.max(5, splitPct - 5));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        hideDragHint();
        applySplit(Math.min(95, splitPct + 5));
      }
    });

    // 悬停局部 2x 放大视口跟随
    frame.addEventListener("pointermove", (e) => {
      if (!zoomed) return;
      const rect = frame.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
      const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
      const orig = `${x.toFixed(1)}% ${y.toFixed(1)}%`;
      baseImg.style.transformOrigin = orig;
      topImg.style.transformOrigin = orig;
      dynCanvas.style.transformOrigin = orig;
    });

    zoomBtn.addEventListener("click", () => {
      zoomed = !zoomed;
      frame.classList.toggle("is-zoomed", zoomed);
      zoomBtn.textContent = zoomed ? "1× 还原" : "2× 放大";
      zoomBtn.classList.toggle("btn-primary", zoomed);
      zoomBtn.classList.toggle("btn-ghost", !zoomed);
      if (!zoomed) {
        baseImg.style.transformOrigin = "50% 50%";
        topImg.style.transformOrigin = "50% 50%";
        dynCanvas.style.transformOrigin = "50% 50%";
      }
      if (opts.onZoomChange) opts.onZoomChange(zoomed);
    });

    resetBtn.addEventListener("click", () => {
      zoomed = false;
      frame.classList.remove("is-zoomed");
      zoomBtn.textContent = "2× 放大";
      zoomBtn.classList.remove("btn-primary");
      zoomBtn.classList.add("btn-ghost");
      baseImg.style.transformOrigin = "50% 50%";
      topImg.style.transformOrigin = "50% 50%";
      dynCanvas.style.transformOrigin = "50% 50%";
      applySplit(50);
    });

    async function render() {
      if (!currentCase) return;
      const c = currentCase;
      const hasPred = Boolean(c.hasPrediction && c.urls && c.urls.overlay);
      const origUrl = c.urls && c.urls.original ? c.urls.original : "";

      // 每次切换模式先彻底复位所有图层的可见性与裁剪路径，防止上一模式的残留叠加
      topImg.hidden = true;
      topImg.style.clipPath = "none";
      dynCanvas.hidden = true;
      dynCanvas.style.clipPath = "none";
      baseImg.hidden = false;
      baseImg.style.clipPath = "none";
      baseImg.classList.remove("is-heatmap", "is-gt-tint");
      colorbar.hidden = true;
      splitLine.hidden = true;
      dragHint.hidden = true;
      rightTag.hidden = true;
      leftTag.style.opacity = "1";
      rightTag.style.opacity = "1";

      // 当没有分割预测结果时，强制仅显示干净的原图预览与待计算标签
      if (!hasPred) {
        frame.classList.remove("is-split");
        frame.removeAttribute("tabindex");
        frame.removeAttribute("role");
        topImg.removeAttribute("src");
        if (currentMode === "gt" && c.urls && c.urls.gt) {
          baseImg.src = c.urls.gt;
          baseImg.classList.add("is-gt-tint");
          leftTag.textContent = "真实标注 (GT) · 翠绿";
          leftTag.hidden = false;
        } else {
          baseImg.src = origUrl;
          leftTag.textContent = "原图预览 · 待计算";
          leftTag.hidden = false;
        }
        statusName.textContent = c.name || "未命名影像";
        statusName.title = c.name || "";
        statusSize.textContent = `· ${c.rawSize || "未知尺寸"}`;
        return;
      }

      const mode = currentMode;
      const isSplit = mode === "split";
      frame.classList.toggle("is-split", isSplit);
      if (isSplit) {
        frame.setAttribute("tabindex", "0");
        frame.setAttribute("role", "slider");
      } else {
        frame.removeAttribute("tabindex");
        frame.removeAttribute("role");
      }
      splitLine.hidden = !isSplit;
      dragHint.hidden = !(isSplit && !hasDraggedSplit);
      leftTag.hidden = false;
      rightTag.hidden = !isSplit;

      // 是否具备动态 Canvas 渲染能力（HTTP 下实时算出的 predMask 与原图叠加/掩码/GT误差）
      let usedDynCanvas = false;
      if (
        dynamicState.predMask &&
        (mode === "split" || mode === "overlay" || mode === "mask" || mode === "compare_gt")
      ) {
        const renderMode = mode === "split" ? "overlay" : mode;
        usedDynCanvas = await LumenApp.MatrixEngine.renderToCanvas({
          canvas: dynCanvas,
          mode: renderMode,
          origUrl,
          probMatrix: dynamicState.probMatrix,
          predMask: dynamicState.predMask,
          gtUrl: c.urls.gt,
          alpha: dynamicState.alpha,
        });
      }

      if (isSplit) {
        baseImg.hidden = false;
        baseImg.src = origUrl;
        if (usedDynCanvas) {
          topImg.hidden = true;
          topImg.removeAttribute("src");
          dynCanvas.hidden = false;
        } else {
          dynCanvas.hidden = true;
          topImg.hidden = false;
          topImg.src = c.urls.overlay;
        }
        leftTag.textContent = "原图";
        rightTag.textContent = "分割结果";
        applySplit(splitPct);
      } else if (mode === "overlay") {
        topImg.hidden = true;
        topImg.removeAttribute("src");
        if (usedDynCanvas) {
          baseImg.hidden = true;
          dynCanvas.hidden = false;
          dynCanvas.style.clipPath = "none";
        } else {
          dynCanvas.hidden = true;
          baseImg.hidden = false;
          baseImg.src = c.urls.overlay;
        }
        leftTag.textContent = "红色叠加显示";
      } else if (mode === "mask") {
        topImg.hidden = true;
        topImg.removeAttribute("src");
        if (usedDynCanvas) {
          baseImg.hidden = true;
          dynCanvas.hidden = false;
          dynCanvas.style.clipPath = "none";
        } else {
          dynCanvas.hidden = true;
          baseImg.hidden = false;
          baseImg.src = c.urls.mask;
        }
        leftTag.textContent = "二值分割掩码";
      } else if (mode === "probability") {
        dynCanvas.hidden = true;
        topImg.hidden = true;
        topImg.removeAttribute("src");
        baseImg.hidden = false;
        baseImg.classList.add("is-heatmap");
        baseImg.src = c.urls.probability;
        colorbar.hidden = false;
        leftTag.textContent = "预测概率热图";
      } else if (mode === "gt") {
        dynCanvas.hidden = true;
        topImg.hidden = true;
        topImg.removeAttribute("src");
        baseImg.hidden = false;
        if (c.urls.gt) {
          baseImg.classList.add("is-gt-tint");
          baseImg.src = c.urls.gt;
          leftTag.textContent = "真实标注 (GT) · 翠绿";
        } else {
          baseImg.src = origUrl;
          leftTag.textContent = "暂无真实标注";
        }
      } else if (mode === "compare_gt") {
        topImg.hidden = true;
        topImg.removeAttribute("src");
        if (usedDynCanvas) {
          baseImg.hidden = true;
          dynCanvas.hidden = false;
          dynCanvas.style.clipPath = "none";
          leftTag.innerHTML = `<span class="viewer-legend-item"><i class="dot-tp"></i>重叠 TP</span><span class="viewer-legend-item"><i class="dot-fp"></i>误报 FP</span><span class="viewer-legend-item"><i class="dot-fn"></i>漏检 FN</span>`;
        } else {
          dynCanvas.hidden = true;
          baseImg.hidden = false;
          baseImg.src = c.urls.gt || c.urls.overlay;
          leftTag.textContent = "真实标注对比";
        }
      } else {
        dynCanvas.hidden = true;
        topImg.hidden = true;
        topImg.removeAttribute("src");
        baseImg.hidden = false;
        baseImg.src = origUrl;
        leftTag.textContent = "原始输入影像";
      }

      statusName.textContent = c.name || "未命名影像";
      statusName.title = c.name || "";
      statusSize.textContent = `· ${String(c.outputSize || "256×256").replace(/\s+/g, "")}`;
    }

    return {
      setCase(caseItem, dyn = null) {
        currentCase = caseItem;
        if (dyn) dynamicState = { ...dynamicState, ...dyn };
        else dynamicState = { probMatrix: null, predMask: null, alpha: 0.45 };
        render();
      },
      setMode(mode) {
        currentMode = mode;
        render();
      },
      setDynamic(dyn) {
        dynamicState = { ...dynamicState, ...dyn };
        render();
      },
      getMode() {
        return currentMode;
      },
    };
  }

  LumenApp.Viewer = { createViewer };
})(window);
