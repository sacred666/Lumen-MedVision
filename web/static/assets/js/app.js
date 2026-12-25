/* 曦界智影 · Lumen UI 2.0 全局 Store、路由、弹窗与导航状态控制器 */
(function (global) {
  const LumenApp = (global.LumenApp = global.LumenApp || {});
  const $ = (id) => document.getElementById(id);

  /** 安全转义动态文本与 HTML 属性，防止特殊文件名破坏 DOM 或引发 XSS */
  function escapeHtml(val) {
    return String(val === null || val === undefined ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /** 同步 range-slider 的紫色渐变填充位置与当前值 */
  function syncSliderBg(inp) {
    if (!inp) return;
    const min = Number(inp.min || 0);
    const max = Number(inp.max || 1);
    const val = Number(inp.value || 0);
    const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
    inp.style.background = `linear-gradient(90deg, var(--accent-primary) ${pct}%, #2C375D ${pct}%)`;
  }

  LumenApp.escapeHtml = escapeHtml;
  LumenApp.syncSliderBg = syncSliderBg;

  const ALLOWED_EXT = /\.(png|jpe?g|bmp|tiff?|webp)$/i;
  const MAX_FILE_BYTES = 10 * 1024 * 1024;
  const defaultLibFilter = () => ({ query: "", source: "all", gt: "all", sort: "name", layout: "grid", page: 1 });

  const state = {
    route: "home",
    activeTask: "busi",
    activeCaseId: "busi_benign_101", // 与默认工作台乳腺超声样例及权重严格一致
    threshold: 0.5,
    overlayAlpha: 0.45,
    studioViewMode: "split",
    detailViewMode: "split",
    algoTab: "framework",
    studioDynamic: null,
    inferLoading: false,
    userCases: [],
    userRecords: [],
    runtime: LumenApp.Storage.loadRuntimePrefs(),
    envStatus: {
      connected: false,
      ready: false,
      mode: "offline",
      device: "未检测",
      vram: "未检测",
      framework: "未连接",
      cudaVersion: "—",
      cuda: false,
      errorReason: null,
      modelsLoaded: { isic: false, busi: false },
      weights: { isic: false, busi: false },
    },
    libraryFilter: { isic: defaultLibFilter(), busi: defaultLibFilter() },
    historyFilter: { query: "", task: "all", source: "all" },
  };

  let toastTimer;
  function showToast(msg) {
    clearTimeout(toastTimer);
    const el = $("toast");
    el.textContent = msg;
    el.classList.add("show");
    toastTimer = setTimeout(() => el.classList.remove("show"), 3600);
  }

  function getAllCases() {
    const builtins = LumenApp.BUILTIN_CASES || [];
    return [...state.userCases, ...builtins];
  }

  function getCasesByTask(task) {
    return getAllCases().filter((c) => c.task === task);
  }

  function getActiveCase() {
    const all = getAllCases();
    return all.find((c) => c.id === state.activeCaseId) || all.find((c) => c.task === state.activeTask) || all[0];
  }

  function setState(patch) {
    Object.assign(state, patch);
  }

  /** 构建最近可视化记录（优先用户真实推理记录，再补充已验收样例记录） */
  function getRecentDisplayRecords() {
    const builtins = LumenApp.BUILTIN_CASES || [];
    const defaultDemos = [
      builtins.find((c) => c.id === "busi_benign_101"),
      builtins.find((c) => c.id === "isic_ISIC_0000025"),
      builtins.find((c) => c.id === "busi_benign_244"),
    ].filter(Boolean);

    const userReal = state.userRecords.map((r) => ({
      id: r.caseId,
      name: r.name,
      dataset: r.dataset,
      recordedAt: r.recordedAt,
      source: r.source,
      hasGt: r.hasGt,
      hasPrediction: true,
      dice: r.dice,
      iou: r.iou,
      foregroundRatio: r.foregroundRatio,
      urls: { overlay: r.thumbUrl, original: r.thumbUrl },
    }));

    return [...userReal, ...defaultDemos];
  }

  /** 为 P06 历史页面生成全部真实记录列表 */
  function getAllHistoryEntries() {
    const userEntries = state.userRecords.map((r) => ({
      ...r,
      deletable: true,
    }));
    const builtinEntries = (LumenApp.BUILTIN_CASES || []).map((c) => ({
      recordId: `builtin_${c.id}`,
      caseId: c.id,
      name: c.name,
      task: c.task,
      dataset: c.dataset,
      source: "builtin",
      runtimeLabel: "离线演示",
      threshold: c.threshold,
      resultSource: c.resultSource,
      hasGt: c.hasGt,
      dice: c.dice,
      iou: c.iou,
      recordedAt: c.recordedAt,
      createdAt: 0,
      thumbUrl: c.urls.overlay,
      deletable: false,
    }));
    return [...userEntries, ...builtinEntries];
  }

  function updateShellChrome() {
    const r = state.route;
    // 左侧导航高亮（首页与算法概述各自独立高亮）
    document.querySelectorAll("[data-side-route]").forEach((el) => {
      const target = el.dataset.sideRoute;
      const isActive = target === r;
      el.classList.toggle("active", isActive);
    });

    // 顶部横向导航高亮（仅在算法概述/工作台/指南及工作台子视图高亮对应页）
    document.querySelectorAll("[data-top-route]").forEach((el) => {
      const target = el.dataset.topRoute;
      const isActive =
        r === "overview"
          ? target === "overview"
          : (r === "studio" || r === "detail" || r === "history")
            ? target === "studio"
            : r === "guide"
              ? target === "guide"
              : false;
      el.classList.toggle("active", isActive);
    });

    // 左侧动态数量徽章
    const isicBadge = $("sideIsicBadge");
    const busiBadge = $("sideBusiBadge");
    if (isicBadge) isicBadge.textContent = String(getCasesByTask("isic").length);
    if (busiBadge) busiBadge.textContent = String(getCasesByTask("busi").length);

    // 左下角 UG-SSM 卡片副标题随主板块切换（精简文案消除孤字换行）
    const brandDesc = $("sidebarBrandDesc");
    if (brandDesc) {
      brandDesc.textContent =
        r === "home" || r === "overview"
          ? "不确定性引导自监督预训练框架"
          : "皮肤镜 · 乳腺超声病灶分割";
    }

    // 顶部运行模式与连接状态胶囊
    const pill = $("topRuntimePill");
    const pillText = $("topRuntimeText");
    const modeName = state.runtime.mode === "offline" ? "离线演示" : state.runtime.mode === "local" ? "本地 GPU" : "远程 GPU";
    const isOnline = state.runtime.mode !== "offline" && state.envStatus.connected && state.envStatus.ready;
    pill.classList.toggle("is-online", isOnline);
    pill.classList.toggle("is-offline", !isOnline);
    pillText.textContent = isOnline
      ? `${modeName} · 已连接`
      : state.runtime.mode === "offline"
        ? "离线演示 · 未连接计算服务"
        : `${modeName} · 未连接`;

    // 同步标签页标题
    const titles = {
      home: "曦界智影 · Lumen — 首页与算法概述",
      overview: "曦界智影 · Lumen — 算法概述",
      studio: "曦界智影 · Lumen — 分割工作台",
      "dataset-isic": "曦界智影 · Lumen — ISIC 2017 资源库",
      "dataset-busi": "曦界智影 · Lumen — BUSI 资源库",
      detail: "曦界智影 · Lumen — 分割可视化详情",
      history: "曦界智影 · Lumen — 可视化历史记录",
      guide: "曦界智影 · Lumen — 使用指南",
    };
    document.title = titles[r] || titles.home;
  }

  function renderCurrentPage() {
    const host = $("pageHost");
    const r = state.route;
    updateShellChrome();

    if (r === "home") {
      LumenApp.Pages.renderOverview(host, store);
    } else if (r === "overview") {
      LumenApp.Pages.renderAlgorithm(host, store);
    } else if (r === "studio") {
      LumenApp.Pages.renderStudio(host, store);
    } else if (r === "dataset-isic") {
      LumenApp.Pages.renderDataset(host, store, "isic");
    } else if (r === "dataset-busi") {
      LumenApp.Pages.renderDataset(host, store, "busi");
    } else if (r === "detail") {
      LumenApp.Pages.renderDetail(host, store);
    } else if (r === "history") {
      LumenApp.Pages.renderHistory(host, store);
    } else if (r === "guide") {
      LumenApp.Pages.renderGuide(host, store);
    }
  }

  function setSidebarOpen(open) {
    $("sidebar").classList.toggle("is-open", open);
    const backdrop = $("sidebarBackdrop");
    if (backdrop) backdrop.hidden = !open;
  }

  function navigate(route) {
    const valid = ["home", "overview", "studio", "dataset-isic", "dataset-busi", "detail", "history", "guide"];
    const next = valid.includes(route) ? route : "home";
    state.route = next;
    if (global.location.hash.slice(1) !== next) {
      global.location.hash = next;
    }
    setSidebarOpen(false);
    renderCurrentPage();
    global.scrollTo(0, 0);
  }

  /** 刷新或自动探测本地 / 远程 GPU 计算服务，命中后自动回填地址并切换 UI 状态 */
  async function refreshEnvironment(silent = true, allowAutoDiscover = false) {
    let env = null;
    let discovered = null;

    if (allowAutoDiscover) {
      discovered = await LumenApp.ApiClient.discoverService(state.runtime);
      if (discovered && discovered.env.connected) {
        env = discovered.env;
        const nextMode = discovered.env.mode || state.runtime.mode;
        const nextRuntime = {
          ...state.runtime,
          mode: nextMode,
          manualOffline: false,
        };
        if (nextMode === "remote") {
          nextRuntime.remoteUrl = discovered.url;
        } else {
          nextRuntime.localUrl = discovered.url;
        }
        state.runtime = nextRuntime;
        LumenApp.Storage.saveRuntimePrefs(state.runtime);
      } else {
        env = LumenApp.ApiClient.buildOfflineEnv(
          state.runtime.mode,
          "未检测到运行中的计算服务（请确认本地 uvicorn 已启动，或已运行 open-remote-gpu.ps1 / VS Code 端口转发）"
        );
      }
    } else {
      env = await LumenApp.ApiClient.checkHealthAndEnv(state.runtime);
    }

    state.envStatus = env;
    updateShellChrome();
    if (!silent) {
      if (env.connected) {
        const modeText = state.runtime.mode === "remote" ? "远程 GPU" : "本地 GPU";
        showToast(
          discovered
            ? `已自动连接${modeText}：${env.device}`
            : `已连接${modeText}：${env.device}`
        );
      } else {
        showToast(
          state.runtime.mode === "offline"
            ? "未检测到运行中的本地或远程计算服务，保持离线演示模式"
            : env.errorReason || "暂未连接到计算服务，请检查服务地址与运行状态"
        );
      }
    }
    if (state.route === "studio" || state.route === "detail") renderCurrentPage();
    return Boolean(env && env.connected);
  }

  function switchRuntimeMode(mode) {
    const manualOffline = mode === "offline";
    state.runtime = { ...state.runtime, mode, manualOffline };
    LumenApp.Storage.saveRuntimePrefs(state.runtime);
    if (manualOffline) {
      state.envStatus = LumenApp.ApiClient.buildOfflineEnv("offline");
      updateShellChrome();
      renderCurrentPage();
      return;
    }
    // 切换至本地/远程模式时，若地址为空则自动探测常用端口（18765 / 8010）
    const activeUrl = mode === "remote" ? state.runtime.remoteUrl : state.runtime.localUrl;
    refreshEnvironment(false, !String(activeUrl || "").trim());
    renderCurrentPage();
  }

  function updateRuntimeEndpoint(mode, url) {
    const cleanUrl = String(url || "").trim();
    if (!cleanUrl) {
      // 地址栏留空点「检测连接」时自动并发探测候选端口，实现零手填接入
      refreshEnvironment(false, true);
      return;
    }
    const targetMode = mode === "offline" ? LumenApp.ApiClient.inferModeFromUrl(cleanUrl, "local") : mode;
    state.runtime.mode = targetMode;
    state.runtime.manualOffline = false;
    if (targetMode === "local") state.runtime.localUrl = cleanUrl || "http://127.0.0.1:8010";
    if (targetMode === "remote") state.runtime.remoteUrl = cleanUrl;
    LumenApp.Storage.saveRuntimePrefs(state.runtime);
    refreshEnvironment(false, false);
  }

  function selectTaskAndDefaultCase(task) {
    state.activeTask = task;
    const list = getCasesByTask(task);
    const current = getActiveCase();
    if (!current || current.task !== task) {
      state.activeCaseId = list[0] ? list[0].id : null;
      state.studioDynamic = null;
    }
    renderCurrentPage();
  }

  async function selectCaseById(caseId) {
    let found = getAllCases().find((c) => c.id === caseId);
    // 若页面刷新后从历史记录点击查看实时记录详情，则依据持久化元数据重构展示对象
    if (!found) {
      const hist = state.userRecords.find((r) => r.caseId === caseId || r.recordId === caseId);
      if (hist) {
        found = {
          id: hist.caseId,
          task: hist.task,
          dataset: hist.dataset,
          name: hist.name,
          stem: (hist.name || "result").replace(/\.[^.]+$/, ""),
          source: hist.source || "realtime",
          hasGt: Boolean(hist.hasGt),
          hasPrediction: true,
          resultSource: hist.resultSource,
          rawSize: hist.rawSize || "—",
          outputSize: "256 × 256",
          threshold: hist.threshold ?? 0.5,
          forwardMs: hist.forwardMs ?? null,
          foregroundPixels: hist.foregroundPixels ?? null,
          foregroundRatio: hist.foregroundRatio ?? null,
          probabilityMean: hist.probabilityMean ?? null,
          dice: hist.dice ?? null,
          iou: hist.iou ?? null,
          recordedAt: hist.recordedAt,
          urls: hist.urls || { original: hist.thumbUrl, overlay: hist.thumbUrl },
        };
      }
    }
    if (!found) return;
    state.activeCaseId = found.id;
    state.activeTask = found.task;
    state.studioDynamic = null;

    let dynamicLoaded = false;
    if (found.hasPrediction && found.urls && found.urls.npy) {
      const probMatrix = await LumenApp.MatrixEngine.loadProbabilityMatrix(found.urls.npy);
      if (probMatrix) {
        const recomputed = await LumenApp.MatrixEngine.recomputeWithThreshold({
          probMatrix,
          threshold: state.threshold,
          gtUrl: found.urls.gt,
        });
        if (recomputed) {
          state.studioDynamic = { probMatrix, ...recomputed, alpha: state.overlayAlpha };
          dynamicLoaded = true;
        }
      }
    }
    // 静态模式下同步回病例真实阈值，避免滑块与静态指标口径不一致
    if (!dynamicLoaded) {
      state.threshold = found.threshold !== null && found.threshold !== undefined ? Number(found.threshold) : 0.5;
    }
    renderCurrentPage();
  }

  /** 执行单次前向分割（需在本地/远程 GPU 已连接时运行） */
  async function executeRealtimeSegmentation() {
    const current = getActiveCase();
    if (!current) return showToast("请先选择或导入一张医学影像");
    if (state.runtime.mode === "offline" || !state.envStatus.connected || !state.envStatus.ready) {
      return showToast("当前未连接 GPU 计算服务，仅可浏览内置样例结果。");
    }

    state.inferLoading = true;
    renderCurrentPage();

    try {
      let fileBlob = current.imageBlob;
      if (!fileBlob && current.urls && current.urls.original) {
        try {
          const res = await fetch(current.urls.original);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          fileBlob = await res.blob();
        } catch (_) {
          if (global.location.protocol === "file:") {
            throw new Error("当前通过 file:// 打开，请点击「导入图像」选择本地文件，或直接访问计算服务网址（如 http://127.0.0.1:18765/#studio）");
          }
          throw new Error("无法读取待推理影像文件");
        }
      }
      if (!fileBlob) throw new Error("无法读取待推理影像文件");

      const uploadFile = fileBlob instanceof File ? fileBlob : new File([fileBlob], current.name, { type: "image/png" });
      const payload = await LumenApp.ApiClient.segment(state.runtime, {
        file: uploadFile,
        task: state.activeTask,
        threshold: state.threshold,
      });

      const m = payload.metrics;
      let dice = null;
      let iou = null;
      let dyn = null;

      // 若原病例存在真实标注 GT，则在前端基于概率矩阵计算单图 Dice/IoU
      if (payload.urls.npy) {
        const probMatrix = await LumenApp.MatrixEngine.loadProbabilityMatrix(payload.urls.npy);
        if (probMatrix) {
          const recomputed = await LumenApp.MatrixEngine.recomputeWithThreshold({
            probMatrix,
            threshold: m.threshold,
            gtUrl: current.urls ? current.urls.gt : null,
          });
          if (recomputed) {
            dice = recomputed.dice;
            iou = recomputed.iou;
            dyn = { probMatrix, ...recomputed, alpha: state.overlayAlpha };
          }
        }
      }

      const now = new Date();
      const timeLabel = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

      const targetId = current.source === "builtin" ? `rt_builtin_${current.id}` : current.id;
      const mergedUrls = {
        ...payload.urls,
        original:
          current.source !== "builtin" && current.urls && String(current.urls.original || "").startsWith("blob:")
            ? current.urls.original
            : payload.urls.original,
        gt: current.urls ? current.urls.gt : null,
      };
      const updatedCase = {
        ...current,
        id: targetId,
        source: "realtime",
        hasPrediction: true,
        latestResultId: payload.result_id,
        resultSource: `${state.runtime.mode === "local" ? "本地 GPU" : "远程 GPU"} · 实时计算`,
        outputSize: "256 × 256",
        threshold: m.threshold,
        forwardMs: m.forward_ms,
        foregroundPixels: m.foreground_pixels,
        foregroundRatio: m.foreground_ratio,
        probabilityMean: m.probability_mean,
        dice,
        iou,
        recordedAt: timeLabel,
        createdAt: current.source === "builtin" ? now.getTime() : (current.createdAt || now.getTime()),
        urls: mergedUrls,
        resultUrls: { ...payload.urls },
      };

      const existIdx = state.userCases.findIndex((c) => c.id === targetId);
      if (existIdx >= 0) {
        state.userCases[existIdx] = updatedCase;
      } else {
        state.userCases.unshift(updatedCase);
      }
      if (current.source !== "builtin") {
        await LumenApp.Storage.updateUserCasePrediction(targetId, updatedCase);
      }
      state.activeCaseId = updatedCase.id;
      state.studioDynamic = dyn;
      if (state.envStatus && state.envStatus.modelsLoaded) {
        state.envStatus.modelsLoaded[state.activeTask] = true;
      }

      const rec = {
        recordId: payload.result_id,
        caseId: updatedCase.id,
        name: updatedCase.name,
        task: updatedCase.task,
        dataset: updatedCase.dataset,
        source: "realtime",
        runtimeLabel: state.runtime.mode === "local" ? "本地 GPU" : "远程 GPU",
        rawSize: updatedCase.rawSize,
        threshold: m.threshold,
        forwardMs: m.forward_ms,
        foregroundPixels: m.foreground_pixels,
        probabilityMean: m.probability_mean,
        resultSource: updatedCase.resultSource,
        hasGt: updatedCase.hasGt,
        dice,
        iou,
        foregroundRatio: m.foreground_ratio,
        recordedAt: timeLabel,
        createdAt: now.getTime(),
        thumbUrl: payload.urls.overlay,
        urls: { ...payload.urls, gt: current.urls ? current.urls.gt : null },
      };
      state.userRecords.unshift(rec);
      await LumenApp.Storage.saveRecord(rec);
      showToast(`分割完成，耗时 ${m.forward_ms.toFixed(2)} ms`);
    } catch (err) {
      showToast(err.message || "分割计算失败，请检查计算服务日志");
    } finally {
      state.inferLoading = false;
      updateShellChrome();
      renderCurrentPage();
    }
  }

  /* ================= 弹窗管理（导入、选图、节点配置、算法详情） ================= */
  let lastFocusedEl = null;

  function openModal(title, bodyHtml, onMount) {
    if ($("appModal").hidden) {
      lastFocusedEl = document.activeElement;
    }
    $("modalTitle").textContent = title;
    $("modalBody").innerHTML = bodyHtml;
    $("appModal").hidden = false;
    if (onMount) onMount($("modalBody"));
    const firstFocus = $("modalBody").querySelector("input, select, button") || $("modalCloseBtn");
    if (firstFocus && typeof firstFocus.focus === "function") firstFocus.focus();
  }

  function closeModal() {
    $("appModal").hidden = true;
    $("modalBody").innerHTML = "";
    if (lastFocusedEl && typeof lastFocusedEl.focus === "function") {
      lastFocusedEl.focus();
      lastFocusedEl = null;
    }
  }

  function openConfirmModal(title, message, confirmText, onConfirm) {
    openModal(
      title,
      `
        <div style="display:grid;gap:16px;">
          <p style="margin:0;font-size:13.5px;line-height:1.65;color:var(--text-secondary);">${escapeHtml(message)}</p>
          <div style="display:flex;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-ghost btn-sm" id="confirmCancelBtn">取消</button>
            <button type="button" class="btn btn-danger btn-sm" id="confirmOkBtn">${escapeHtml(confirmText || "确认")}</button>
          </div>
        </div>
      `,
      (body) => {
        body.querySelector("#confirmCancelBtn").addEventListener("click", closeModal);
        body.querySelector("#confirmOkBtn").addEventListener("click", async () => {
          closeModal();
          await onConfirm();
        });
      }
    );
  }

  function openImportModal(defaultTask = "isic", jumpToStudioAfter = false, batchMode = false) {
    openModal(
      batchMode ? "批量导入医学影像" : "导入医学影像与可选真实标注",
      `
        <div style="display:grid;gap:14px;">
          <div>
            <label style="display:block;font-size:12.5px;color:var(--text-secondary);margin-bottom:6px;">所属数据集</label>
            <select class="field-select" id="impTaskSelect">
              <option value="isic" ${defaultTask === "isic" ? "selected" : ""}>ISIC 2017（皮肤镜影像）</option>
              <option value="busi" ${defaultTask === "busi" ? "selected" : ""}>BUSI（乳腺超声影像）</option>
            </select>
          </div>
          <div>
            <label style="display:block;font-size:12.5px;color:var(--text-secondary);margin-bottom:6px;">选择医学影像（PNG / JPG / TIFF / BMP / WebP，单文件不超过 10 MB）</label>
            <input type="file" class="field-input" id="impFileInput" style="padding:7px;" accept=".png,.jpg,.jpeg,.bmp,.tif,.tiff,.webp,image/*" ${batchMode ? "multiple" : ""} />
          </div>
          ${
            !batchMode
              ? `<div>
                   <label style="display:block;font-size:12.5px;color:var(--text-secondary);margin-bottom:6px;">可选：导入对应真实标注掩码 (GT)</label>
                   <input type="file" class="field-input" id="impGtInput" style="padding:7px;" accept=".png,.jpg,.jpeg,.bmp,.tif,.tiff,image/*" />
                   <small style="display:block;margin-top:4px;font-size:11.5px;color:var(--text-muted);">未提供 GT 时仍可浏览预览，系统仅在存在真实标注时计算 Dice 与 IoU。</small>
                 </div>`
              : ""
          }
          <div id="impPreviewTip" style="font-size:12.5px;color:var(--text-secondary);">导入后的影像将保存至浏览器本地 IndexedDB，刷新页面后自动恢复。</div>
          <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:4px;">
            <button type="button" class="btn btn-ghost btn-sm" id="impCancelBtn">取消</button>
            <button type="button" class="btn btn-primary btn-sm" id="impConfirmBtn">确认导入</button>
          </div>
        </div>
      `,
      (body) => {
        body.querySelector("#impCancelBtn").addEventListener("click", closeModal);
        const confirmBtn = body.querySelector("#impConfirmBtn");
        confirmBtn.addEventListener("click", async () => {
          const files = Array.from(body.querySelector("#impFileInput").files || []);
          const task = body.querySelector("#impTaskSelect").value;
          const gtInput = body.querySelector("#impGtInput");
          const gtFile = gtInput && gtInput.files[0] ? gtInput.files[0] : null;

          if (!files.length) return showToast("请先选择要导入的影像文件");

          confirmBtn.disabled = true;
          confirmBtn.textContent = "导入中…";

          let added = 0;
          let dupCount = 0;
          let sessionOnly = false;
          let lastCase = null;

          for (const file of files) {
            if (!ALLOWED_EXT.test(file.name) || (file.type && !file.type.startsWith("image/"))) {
              showToast(`跳过不支持的文件：${file.name}`);
              continue;
            }
            if (file.size > MAX_FILE_BYTES) {
              showToast(`跳过超过 10 MB 的文件：${file.name}`);
              continue;
            }
            try {
              const res = await LumenApp.Storage.importCase({
                file,
                task,
                gtFile: files.length === 1 ? gtFile : null,
                existingCases: getAllCases(),
              });
              if (res.duplicate) {
                dupCount++;
                lastCase = res.caseItem;
              } else {
                state.userCases.unshift(res.caseItem);
                added++;
                if (res.persisted === false) sessionOnly = true;
                lastCase = res.caseItem;
              }
            } catch (err) {
              showToast(err.message || `导入 ${file.name} 失败`);
            }
          }

          closeModal();
          if (lastCase && (jumpToStudioAfter || added === 1)) {
            state.activeTask = task;
            state.activeCaseId = lastCase.id;
            state.studioDynamic = null;
          }
          renderCurrentPage();
          showToast(
            added > 0
              ? `成功导入 ${added} 张影像${dupCount ? `，跳过 ${dupCount} 张重复文件` : ""}${sessionOnly ? "（当前环境仅会话内保留）" : ""}`
              : dupCount > 0
                ? "检测到重复影像文件，已跳过导入"
                : "未导入任何有效影像"
          );
        });
      }
    );
  }

  function openCasePickerModal(defaultTask = "isic") {
    let pickTask = defaultTask;
    const renderPickerBody = (body) => {
      const list = getCasesByTask(pickTask);
      body.innerHTML = `
        <div class="ring-tabs" role="group" aria-label="切换资源库" style="margin-bottom:12px;">
          <button type="button" class="${pickTask === "isic" ? "active" : ""}" data-pick-task="isic">ISIC 2017</button>
          <button type="button" class="${pickTask === "busi" ? "active" : ""}" data-pick-task="busi">BUSI</button>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px;">
          ${list
            .map(
              (c) => `
            <button type="button" class="record-card ${state.activeCaseId === c.id ? "active" : ""}" data-pick-id="${escapeHtml(c.id)}" style="flex-direction:column;align-items:stretch;padding:8px;">
              <img src="${escapeHtml((c.urls && (c.urls.overlay || c.urls.original)) || "")}" style="width:100%;height:105px;border-radius:6px;object-fit:cover;" alt="${escapeHtml(c.name)}" />
              <div class="record-card-info" style="margin-top:6px;">
                <strong title="${escapeHtml(c.name)}">${escapeHtml(c.name)}</strong>
                <small>${c.source === "builtin" ? "内置样例" : c.source === "realtime" ? "实时结果" : "用户导入"}${c.hasGt ? " · 含 GT" : ""}</small>
              </div>
            </button>`
            )
            .join("")}
        </div>
      `;
      body.querySelectorAll("[data-pick-task]").forEach((tBtn) =>
        tBtn.addEventListener("click", () => {
          pickTask = tBtn.dataset.pickTask;
          renderPickerBody(body);
        })
      );
      body.querySelectorAll("[data-pick-id]").forEach((btn) =>
        btn.addEventListener("click", () => {
          closeModal();
          selectCaseById(btn.dataset.pickId);
        })
      );
    };
    openModal("从资源库选择影像", `<div id="pickerHost"></div>`, (body) => {
      renderPickerBody(body.querySelector("#pickerHost"));
    });
  }

  function openRuntimeModal() {
    const r = state.runtime;
    const e = state.envStatus;
    openModal(
      "计算服务与运行模式设置",
      `
        <div style="display:grid;gap:14px;">
          <div class="mode-switcher" style="width:fit-content;">
            <button type="button" class="${r.mode === "offline" ? "active" : ""}" data-rm="offline">离线演示</button>
            <button type="button" class="${r.mode === "local" ? "active" : ""}" data-rm="local">本地 GPU</button>
            <button type="button" class="${r.mode === "remote" ? "active" : ""}" data-rm="remote">远程 GPU</button>
          </div>
          <div class="sub-panel" style="padding:12px 14px;font-size:13px;display:grid;gap:6px;">
            <div>服务状态：<strong>${r.mode === "offline" ? "离线演示（使用已验收历史产物）" : e.connected ? "已连接" : "未连接"}</strong></div>
            <div>计算设备：<strong>${r.mode === "offline" ? "未检测" : e.device}</strong></div>
            <div>运行框架：<strong>${r.mode === "offline" ? "未连接" : e.framework}</strong></div>
          </div>
          <div>
            <label style="display:block;font-size:12.5px;color:var(--text-secondary);margin-bottom:6px;">计算服务 URL（留空点击「保存并检测连接」将自动探测 18765 / 8010）</label>
            <input type="text" class="field-input" id="rmUrlInput" value="${escapeHtml(r.mode === "remote" ? r.remoteUrl : r.mode === "local" ? r.localUrl : "")}" placeholder="留空自动探测，或填入 http://127.0.0.1:18765 / 8010" />
            <small style="display:block;margin-top:6px;font-size:11.5px;color:var(--text-muted);line-height:1.5;">远程 GPU 请先运行 <code>.\\web\\open-remote-gpu.ps1</code> 或在 VS Code 转发远端 8000 端口；本地 GPU 请先运行 <code>uvicorn</code>。</small>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-ghost btn-sm" id="rmCloseBtn">关闭</button>
            <button type="button" class="btn btn-secondary btn-sm" id="rmAutoBtn">自动检测服务</button>
            <button type="button" class="btn btn-primary btn-sm" id="rmSaveBtn">保存并检测连接</button>
          </div>
        </div>
      `,
      (body) => {
        body.querySelectorAll("[data-rm]").forEach((btn) =>
          btn.addEventListener("click", () => {
            switchRuntimeMode(btn.dataset.rm);
            closeModal();
            openRuntimeModal();
          })
        );
        body.querySelector("#rmCloseBtn").addEventListener("click", closeModal);
        body.querySelector("#rmAutoBtn").addEventListener("click", () => {
          closeModal();
          refreshEnvironment(false, true);
        });
        body.querySelector("#rmSaveBtn").addEventListener("click", () => {
          const url = body.querySelector("#rmUrlInput").value.trim();
          updateRuntimeEndpoint(state.runtime.mode, url);
          closeModal();
        });
      }
    );
  }

  function openAlgoModal() {
    openModal(
      "UG-SSM 方法原理与三阶段工程转换",
      `
        <div style="display:grid;gap:12px;font-size:13.5px;line-height:1.7;color:var(--text-secondary);">
          <div class="sub-panel" style="padding:12px 14px;">
            <strong style="color:#FFFFFF;">阶段 1：自监督预训练（Teacher–Student）</strong>
            <p style="margin:4px 0 0;">完整医学影像输入动量 Teacher 计算重建误差 E(x, x̂_t) 与不确定性估计 U；Curriculum Masking 基于 U 动态调整遮挡偏好生成 x_mask 供 Student 重建学习；Student 与 Teacher 之间引入特征一致性损失 L_feat，且 Teacher 通过 EMA 随 Student 平滑更新。</p>
          </div>
          <div class="sub-panel" style="padding:12px 14px;">
            <strong style="color:#FFFFFF;">阶段 2：下游分割微调（Encoder → VM-UNet）</strong>
            <p style="margin:4px 0 0;">保留预训练完成的学生 VSS Encoder 权重，接入四阶段对称式解码器与跳跃连接组成 VM-UNet 分割网络，分别针对 ISIC 2017 与 BUSI 监督标注微调。</p>
          </div>
          <div class="sub-panel" style="padding:12px 14px;">
            <strong style="color:#FFFFFF;">阶段 3：网页实际分割应用（单次前向推理）</strong>
            <p style="margin:4px 0 0;">本系统直接加载微调好的下游 VM-UNet 分割权重，对输入的 256×256 RGB 影像执行一次 FP32 前向计算输出概率与二值掩码，不再运行 Teacher、EMA 或课程掩码模块。</p>
          </div>
        </div>
      `
    );
  }

  let pendingAttachCaseId = null;
  function openAttachGtPicker(caseId) {
    pendingAttachCaseId = caseId;
    $("globalGtInput").value = "";
    $("globalGtInput").click();
  }

  function removeUserCase(caseId) {
    const target = state.userCases.find((c) => c.id === caseId);
    const label = target ? target.name : "该影像";
    openConfirmModal("移除导入影像", `确定从本地资源库移除「${label}」吗？此操作仅删除本地导入记录，不会影响内置样例。`, "确认移除", async () => {
      await LumenApp.Storage.removeUserCase(caseId);
      state.userCases = state.userCases.filter((c) => c.id !== caseId);
      if (state.activeCaseId === caseId) {
        const fallback = getCasesByTask(state.activeTask)[0];
        state.activeCaseId = fallback ? fallback.id : null;
        state.studioDynamic = null;
      }
      showToast("已移除用户导入影像");
      renderCurrentPage();
    });
  }

  function deleteHistoryRecord(recordId) {
    const target = state.userRecords.find((r) => r.recordId === recordId);
    const label = target ? target.name : "该条记录";
    openConfirmModal("删除历史记录", `确定删除「${label}」的可视化历史记录吗？`, "确认删除", async () => {
      await LumenApp.Storage.deleteRecord(recordId);
      state.userRecords = state.userRecords.filter((r) => r.recordId !== recordId);
      showToast("已删除该历史记录");
      renderCurrentPage();
    });
  }

  const store = {
    state,
    setState,
    navigate,
    showToast,
    getAllCases,
    getCasesByTask,
    getActiveCase,
    getRecentDisplayRecords,
    getAllHistoryEntries,
    selectTaskAndDefaultCase,
    selectCaseById,
    switchRuntimeMode,
    updateRuntimeEndpoint,
    refreshEnvironment,
    executeRealtimeSegmentation,
    openImportModal,
    openCasePickerModal,
    openRuntimeModal,
    openAlgoModal,
    openAttachGtPicker,
    removeUserCase,
    deleteHistoryRecord,
  };

  async function init() {
    // 绑定全局导航与壳层控件
    document.querySelectorAll("[data-side-route]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.preventDefault();
        navigate(el.dataset.sideRoute);
      });
    });

    document.querySelectorAll("[data-top-route]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.preventDefault();
        navigate(el.dataset.topRoute);
      });
    });

    $("mobileMenuBtn").addEventListener("click", () => {
      const isOpen = $("sidebar").classList.contains("is-open");
      setSidebarOpen(!isOpen);
    });

    const backdrop = $("sidebarBackdrop");
    if (backdrop) {
      backdrop.addEventListener("click", () => setSidebarOpen(false));
    }

    $("topRuntimePill").addEventListener("click", openRuntimeModal);
    $("modalCloseBtn").addEventListener("click", closeModal);
    $("appModal").addEventListener("click", (e) => {
      if (e.target === $("appModal")) closeModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!$("appModal").hidden) closeModal();
        else if ($("sidebar").classList.contains("is-open")) setSidebarOpen(false);
      }
    });

    // 关联 GT 隐藏文件输入回调
    $("globalGtInput").addEventListener("change", async (e) => {
      const gtFile = e.target.files && e.target.files[0];
      if (!gtFile || !pendingAttachCaseId) return;
      try {
        const res = await LumenApp.Storage.attachGtToCase(pendingAttachCaseId, gtFile);
        const target = state.userCases.find((c) => c.id === pendingAttachCaseId);
        if (target) {
          target.hasGt = true;
          target.gtPixels = res.gtPixels;
          target.urls.gt = res.gtUrl;
          // 若是已出结果的实时记录，立即按新 GT 算真实 Dice 与 IoU
          if (target.hasPrediction && target.urls.npy) {
            const probMatrix = await LumenApp.MatrixEngine.loadProbabilityMatrix(target.urls.npy);
            if (probMatrix) {
              const recomputed = await LumenApp.MatrixEngine.recomputeWithThreshold({
                probMatrix,
                threshold: state.threshold,
                gtUrl: res.gtUrl,
              });
              if (recomputed) {
                target.dice = recomputed.dice;
                target.iou = recomputed.iou;
                state.studioDynamic = { probMatrix, ...recomputed, alpha: state.overlayAlpha };
                LumenApp.Storage.updateUserCasePrediction(target.id, target);
              }
            }
          }
        }
        showToast("真实标注 (GT) 已关联并保存至本地存储");
        renderCurrentPage();
      } catch (err) {
        showToast(err.message || "关联 GT 失败");
      } finally {
        pendingAttachCaseId = null;
      }
    });

    // 读取路由 Hash 并立即同步渲染首屏（内置案例已在 manifest.js 就绪，避免异步等待导致首屏闪烁或空白）
    const hashRoute = global.location.hash.slice(1) || "home";
    state.route = hashRoute;
    global.addEventListener("hashchange", () => {
      const next = global.location.hash.slice(1) || "home";
      if (next !== state.route) {
        state.route = next;
        renderCurrentPage();
      }
    });

    renderCurrentPage();
    // 未手动锁定离线模式时，启动即静默自动探测当前同源 / 18765 / 8010 计算服务
    if (!state.runtime.manualOffline) {
      refreshEnvironment(true, true);
    }

    /** 合并恢复的 user_cases 与最新 realtime 历史记录，消除旧版本留下的“已预测+待计算”重复卡片 */
    async function reconcileUserCasesWithRecords(savedCases, savedRecords) {
      const cases = [...(savedCases || [])];
      const records = savedRecords || [];
      const latestRecByKey = new Map();
      for (const r of records) {
        if (r.source !== "realtime") continue;
        const key = `${r.task}::${r.name}`;
        const prev = latestRecByKey.get(key);
        if (!prev || (r.createdAt || 0) > (prev.createdAt || 0)) {
          latestRecByKey.set(key, r);
        }
      }
      const merged = [];
      for (const c of cases) {
        if (!c.hasPrediction && c.source === "user") {
          const hit = latestRecByKey.get(`${c.task}::${c.name}`);
          if (hit) {
            const patch = {
              source: "realtime",
              hasPrediction: true,
              latestResultId: hit.recordId,
              resultSource: hit.resultSource || "远程 GPU · 实时计算",
              outputSize: "256 × 256",
              threshold: hit.threshold ?? 0.5,
              forwardMs: hit.forwardMs ?? null,
              foregroundPixels: hit.foregroundPixels ?? null,
              foregroundRatio: hit.foregroundRatio ?? null,
              probabilityMean: hit.probabilityMean ?? null,
              dice: c.hasGt && hit.dice !== undefined ? hit.dice : c.dice,
              iou: c.hasGt && hit.iou !== undefined ? hit.iou : c.iou,
              recordedAt: hit.recordedAt || c.recordedAt,
              resultUrls: hit.urls || null,
            };
            const synced = {
              ...c,
              ...patch,
              urls: {
                ...(c.urls || {}),
                overlay: (hit.urls && hit.urls.overlay) || hit.thumbUrl || (c.urls && c.urls.overlay) || null,
                mask: (hit.urls && hit.urls.mask) || (c.urls && c.urls.mask) || null,
                probability: (hit.urls && hit.urls.probability) || (c.urls && c.urls.probability) || null,
                npy: (hit.urls && hit.urls.npy) || (c.urls && c.urls.npy) || null,
                summary: (hit.urls && hit.urls.summary) || (c.urls && c.urls.summary) || null,
              },
            };
            merged.push(synced);
            LumenApp.Storage.updateUserCasePrediction(c.id, patch);
            continue;
          }
        }
        merged.push(c);
      }
      return merged;
    }

    // 异步从 IndexedDB 恢复用户导入的样本和历史记录（并自动同步历史推理状态）
    try {
      const [savedCases, savedRecords] = await Promise.all([
        LumenApp.Storage.listUserCases(),
        LumenApp.Storage.listRecords(),
      ]);
      if ((savedCases && savedCases.length) || (savedRecords && savedRecords.length)) {
        state.userRecords = savedRecords || [];
        state.userCases = await reconcileUserCasesWithRecords(savedCases, state.userRecords);
        renderCurrentPage();
      }
    } catch (_) {
      // 无痕/受限环境不支持 IndexedDB 时优雅降级为内置病例模式
    }
  }

  LumenApp.Store = store;
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window);
