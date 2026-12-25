/* P03 & P04：ISIC 2017 与 BUSI 医学影像资源库复用组件 */
(function (global) {
  const LumenApp = (global.LumenApp = global.LumenApp || {});

  const DATASET_INFO = {
    isic: {
      title: "ISIC 2017 皮肤镜影像资源库",
      subtitle: "皮肤镜色素病变图像及对应病灶分割掩码资源管理（模型输入将统一缩放至 256×256 RGB）。",
      tag: "ISIC 2017 · 皮肤镜模态",
    },
    busi: {
      title: "BUSI 乳腺超声影像资源库",
      subtitle: "乳腺超声良性与恶性病灶影像及真实标注资源管理，支持扩充本地测试样本。",
      tag: "BUSI · 乳腺超声模态",
    },
  };

  function renderDatasetPage(host, store, task) {
    const esc = LumenApp.escapeHtml;
    const info = DATASET_INFO[task] || DATASET_INFO.isic;
    const allCases = store.getCasesByTask(task);
    const defaultFilter = () => ({ query: "", source: "all", gt: "all", sort: "name", layout: "grid", page: 1 });
    const getLib = () => {
      const libAll = store.state.libraryFilter || {};
      return libAll[task] || defaultFilter();
    };
    const setLib = (patch) => {
      const libAll = store.state.libraryFilter || {};
      const curr = libAll[task] || defaultFilter();
      const next = { ...curr, ...patch, page: patch.page !== undefined ? patch.page : 1 };
      store.setState({ libraryFilter: { ...libAll, [task]: next } });
      return next;
    };

    const libInit = getLib();

    // 四项真实统计
    const total = allCases.length;
    const builtinCnt = allCases.filter((c) => c.source === "builtin").length;
    const userCnt = allCases.filter((c) => c.source === "user" || c.source === "realtime").length;
    const gtCnt = allCases.filter((c) => c.hasGt).length;

    host.innerHTML = `
      <div class="page-fade">
        <div class="page-header" style="display:flex;align-items:flex-end;justify-content:space-between;flex-wrap:wrap;gap:14px;">
          <div>
            <span class="eyebrow-tag">${esc(info.tag)}</span>
            <div class="page-title-row">
              <h1 class="page-title">${esc(info.title)}</h1>
            </div>
            <p class="page-subtitle" style="margin-top:6px;">${esc(info.subtitle)}</p>
          </div>
          <div style="display:flex;gap:10px;">
            <button type="button" class="btn btn-secondary" id="libImportSingleBtn">
              <svg class="icon"><use href="#i-upload"/></svg> 导入单张影像
            </button>
            <button type="button" class="btn btn-primary" id="libImportBatchBtn">
              <svg class="icon"><use href="#i-plus"/></svg> 批量导入影像
            </button>
          </div>
        </div>

        <!-- 真实统计条 -->
        <section class="stats-4col">
          <div class="stat-tile"><span>影像总数</span><strong class="tabular">${total}</strong></div>
          <div class="stat-tile"><span>内置样例数</span><strong class="tabular">${builtinCnt}</strong></div>
          <div class="stat-tile"><span>用户导入数</span><strong class="tabular">${userCnt}</strong></div>
          <div class="stat-tile"><span>已关联标注 (GT)</span><strong class="tabular">${gtCnt}</strong></div>
        </section>

        <!-- 筛选与视图切换栏（独立于结果列表渲染，避免输入法与焦点中断） -->
        <div class="glass-panel library-toolbar">
          <div class="filter-bar">
            <input type="text" class="field-input" id="libSearchInput" placeholder="搜索文件名…" value="${esc(libInit.query || "")}" />
            <select class="field-select" id="libSourceSelect" aria-label="来源筛选">
              <option value="all" ${libInit.source === "all" ? "selected" : ""}>全部来源</option>
              <option value="builtin" ${libInit.source === "builtin" ? "selected" : ""}>仅内置样例</option>
              <option value="user" ${libInit.source === "user" ? "selected" : ""}>仅用户导入</option>
            </select>
            <select class="field-select" id="libGtSelect" aria-label="标注筛选">
              <option value="all" ${libInit.gt === "all" ? "selected" : ""}>全部标注状态</option>
              <option value="has" ${libInit.gt === "has" ? "selected" : ""}>已有 GT 标注</option>
              <option value="none" ${libInit.gt === "none" ? "selected" : ""}>暂无 GT 标注</option>
            </select>
            <select class="field-select" id="libSortSelect" aria-label="排序方式">
              <option value="name" ${libInit.sort === "name" ? "selected" : ""}>按名称排序</option>
              <option value="time" ${libInit.sort === "time" ? "selected" : ""}>按导入时间排序</option>
              <option value="dice" ${libInit.sort === "dice" ? "selected" : ""}>按 Dice 排序</option>
            </select>
          </div>
          <div class="ring-tabs" role="group" aria-label="布局视图">
            <button type="button" class="${libInit.layout === "grid" ? "active" : ""}" data-lib-layout="grid">网格</button>
            <button type="button" class="${libInit.layout === "list" ? "active" : ""}" data-lib-layout="list">列表</button>
          </div>
        </div>

        <div id="libResultsMount"></div>
      </div>
    `;

    const resultsMount = host.querySelector("#libResultsMount");

    function renderResults() {
      const lib = getLib();
      let filtered = allCases.filter((c) => {
        if (lib.query && !c.name.toLowerCase().includes(lib.query.toLowerCase())) return false;
        if (lib.source === "builtin" && c.source !== "builtin") return false;
        if (lib.source === "user" && c.source === "builtin") return false;
        if (lib.gt === "has" && !c.hasGt) return false;
        if (lib.gt === "none" && c.hasGt) return false;
        return true;
      });

      filtered = [...filtered].sort((a, b) => {
        if (lib.sort === "time") return (b.createdAt || 0) - (a.createdAt || 0);
        if (lib.sort === "dice") return (b.dice || -1) - (a.dice || -1);
        return a.name.localeCompare(b.name, "zh-CN");
      });

      const pageSize = 12;
      const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
      const page = Math.min(Math.max(1, lib.page || 1), totalPages);
      const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

      host.querySelectorAll("[data-lib-layout]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.libLayout === lib.layout);
      });

      resultsMount.innerHTML = `
        ${
          !paged.length
            ? `<div class="glass-panel empty-state">
                 <svg class="icon"><use href="#i-database"/></svg>
                 <h3 style="margin:0 0 6px;">暂无匹配的影像资源</h3>
                 <p style="margin:0;">可调整筛选条件，或点击右上角导入新的医学影像。</p>
               </div>`
            : lib.layout === "grid"
              ? `<section class="cases-grid">
                  ${paged
                    .map(
                      (c) => `
                    <article class="case-card">
                      <div class="case-thumb-box">
                        <img src="${esc((c.urls && (c.urls.overlay || c.urls.original)) || "")}" alt="${esc(c.name)}" loading="lazy" />
                        <div class="case-badges-top">
                          <span class="badge ${c.source === "builtin" ? "badge-purple" : "badge-cyan"}">${c.source === "builtin" ? "内置样例" : c.source === "realtime" ? "实时结果" : "用户导入"}</span>
                          ${c.hasGt ? `<span class="badge badge-ok">含 GT</span>` : `<span class="badge badge-muted">无 GT</span>`}
                        </div>
                      </div>
                      <div class="case-card-body">
                        <div class="case-card-title" title="${esc(c.name)}">${esc(c.name)}</div>
                        <div class="case-card-sub">
                          <span class="tabular">原图 ${esc(c.rawSize || "—")}</span>
                          <span class="tabular" style="color:${c.hasPrediction ? "var(--status-ok)" : "var(--status-warn)"};font-weight:600;">${c.hasPrediction ? (c.hasGt && c.dice !== null ? `Dice ${c.dice.toFixed(4)}` : "已预测") : "待计算"}</span>
                        </div>
                        <div style="font-size:11.5px;color:var(--text-muted);">${esc(c.resultSource)}</div>
                        <div class="case-card-actions">
                          <button type="button" class="btn btn-primary btn-sm" style="flex:1;" data-use-in-studio="${esc(c.id)}">工作台</button>
                          <button type="button" class="btn btn-secondary btn-sm" data-open-detail="${esc(c.id)}">详情</button>
                          ${
                            c.source !== "builtin"
                              ? `<button type="button" class="btn btn-ghost btn-sm" data-attach-gt="${esc(c.id)}" title="关联真实标注掩码">GT</button>
                                 <button type="button" class="btn btn-danger btn-sm" data-remove-case="${esc(c.id)}" title="移除导入影像">删</button>`
                              : ""
                          }
                        </div>
                      </div>
                    </article>`
                    )
                    .join("")}
                 </section>`
              : `<div class="glass-panel history-table-wrap">
                  <table class="cases-list-table">
                    <thead>
                      <tr>
                        <th>缩略图</th><th>文件名</th><th>原图尺寸</th><th>来源</th><th>GT 标注</th><th>预测状态</th><th>结果来源</th><th>操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${paged
                        .map(
                          (c) => `
                        <tr>
                          <td><img src="${esc((c.urls && (c.urls.overlay || c.urls.original)) || "")}" style="width:46px;height:46px;border-radius:6px;object-fit:contain;background:#0A1022;padding:2px;" alt="" /></td>
                          <td><strong>${esc(c.name)}</strong></td>
                          <td class="tabular">${esc(c.rawSize || "—")}</td>
                          <td>${c.source === "builtin" ? "内置样例" : c.source === "realtime" ? "实时结果" : "用户导入"}</td>
                          <td>${c.hasGt ? `<span class="badge badge-ok">已关联</span>` : `<span class="badge badge-muted">未提供</span>`}</td>
                          <td class="tabular">${c.hasPrediction ? (c.hasGt && c.dice !== null ? `Dice ${c.dice.toFixed(4)}` : "已分割") : "待计算"}</td>
                          <td style="color:var(--text-secondary);">${esc(c.resultSource)}</td>
                          <td>
                            <div style="display:flex;gap:6px;">
                              <button type="button" class="btn btn-primary btn-sm" data-use-in-studio="${esc(c.id)}">工作台</button>
                              <button type="button" class="btn btn-secondary btn-sm" data-open-detail="${esc(c.id)}">详情</button>
                              ${
                                c.source !== "builtin"
                                  ? `<button type="button" class="btn btn-ghost btn-sm" data-attach-gt="${esc(c.id)}" title="关联真实标注掩码">GT</button>
                                     <button type="button" class="btn btn-danger btn-sm" data-remove-case="${esc(c.id)}">移除</button>`
                                  : ""
                              }
                            </div>
                          </td>
                        </tr>`
                        )
                        .join("")}
                    </tbody>
                  </table>
                 </div>`
        }

        ${
          totalPages > 1
            ? `<div style="display:flex;justify-content:center;gap:8px;margin-top:20px;">
                 <button type="button" class="btn btn-secondary btn-sm" data-lib-page="${page - 1}" ${page <= 1 ? "disabled" : ""}>上一页</button>
                 <span class="badge badge-muted" style="padding:0 12px;">第 ${page} / ${totalPages} 页（共 ${filtered.length} 条）</span>
                 <button type="button" class="btn btn-secondary btn-sm" data-lib-page="${page + 1}" ${page >= totalPages ? "disabled" : ""}>下一页</button>
               </div>`
            : ""
        }
      `;

      resultsMount.querySelectorAll("[data-lib-page]").forEach((b) =>
        b.addEventListener("click", () => {
          setLib({ page: Number(b.dataset.libPage) });
          renderResults();
        })
      );
      resultsMount.querySelectorAll("[data-use-in-studio]").forEach((b) =>
        b.addEventListener("click", () => {
          store.selectCaseById(b.dataset.useInStudio);
          store.navigate("studio");
        })
      );
      resultsMount.querySelectorAll("[data-open-detail]").forEach((b) =>
        b.addEventListener("click", () => {
          store.selectCaseById(b.dataset.openDetail);
          store.navigate("detail");
        })
      );
      resultsMount.querySelectorAll("[data-attach-gt]").forEach((b) =>
        b.addEventListener("click", () => store.openAttachGtPicker(b.dataset.attachGt))
      );
      resultsMount.querySelectorAll("[data-remove-case]").forEach((b) =>
        b.addEventListener("click", () => store.removeUserCase(b.dataset.removeCase))
      );
    }

    renderResults();

    // 交互绑定：搜索支持中文 IME 输入法组合态且不破坏焦点
    const searchInput = host.querySelector("#libSearchInput");
    let composing = false;
    searchInput.addEventListener("compositionstart", () => {
      composing = true;
    });
    searchInput.addEventListener("compositionend", (e) => {
      composing = false;
      setLib({ query: e.target.value });
      renderResults();
    });
    searchInput.addEventListener("input", (e) => {
      if (composing || e.isComposing) return;
      setLib({ query: e.target.value });
      renderResults();
    });

    host.querySelector("#libSourceSelect").addEventListener("change", (e) => {
      setLib({ source: e.target.value });
      renderResults();
    });
    host.querySelector("#libGtSelect").addEventListener("change", (e) => {
      setLib({ gt: e.target.value });
      renderResults();
    });
    host.querySelector("#libSortSelect").addEventListener("change", (e) => {
      setLib({ sort: e.target.value });
      renderResults();
    });
    host.querySelectorAll("[data-lib-layout]").forEach((b) =>
      b.addEventListener("click", () => {
        setLib({ layout: b.dataset.libLayout });
        renderResults();
      })
    );

    host.querySelector("#libImportSingleBtn").addEventListener("click", () => store.openImportModal(task, false));
    host.querySelector("#libImportBatchBtn").addEventListener("click", () => store.openImportModal(task, false, true));
  }

  LumenApp.Pages = LumenApp.Pages || {};
  LumenApp.Pages.renderDataset = renderDatasetPage;
})(window);
