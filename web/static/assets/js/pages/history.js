/* P06：可视化历史记录页面（严格只展示真实操作与已验收历史，绝无虚构训练/任务进度） */
(function (global) {
  const LumenApp = (global.LumenApp = global.LumenApp || {});

  function renderHistoryPage(host, store) {
    const esc = LumenApp.escapeHtml;
    const allRecords = store.getAllHistoryEntries();
    const fInit = store.state.historyFilter;

    host.innerHTML = `
      <div class="page-fade">
        <div class="page-header">
          <span class="eyebrow-tag">可视化记录管理</span>
          <div class="page-title-row">
            <h1 class="page-title">可视化历史记录</h1>
            <p class="page-subtitle">浏览并管理实时分割记录及离线预置真实样例历史，支持筛选与单条导出。</p>
          </div>
        </div>

        <div class="glass-panel library-toolbar">
          <div class="filter-bar">
            <input type="text" class="field-input" id="histSearch" placeholder="按影像名称搜索…" value="${esc(fInit.query || "")}" />
            <select class="field-select" id="histTask" aria-label="数据集筛选">
              <option value="all" ${fInit.task === "all" ? "selected" : ""}>全部数据集</option>
              <option value="isic" ${fInit.task === "isic" ? "selected" : ""}>ISIC 2017</option>
              <option value="busi" ${fInit.task === "busi" ? "selected" : ""}>BUSI</option>
            </select>
            <select class="field-select" id="histSource" aria-label="记录来源筛选">
              <option value="all" ${fInit.source === "all" ? "selected" : ""}>全部来源</option>
              <option value="realtime" ${fInit.source === "realtime" ? "selected" : ""}>仅本次/实时操作</option>
              <option value="builtin" ${fInit.source === "builtin" ? "selected" : ""}>仅内置验收样例</option>
            </select>
          </div>
          <span class="badge badge-muted" id="histCountBadge">共 0 条记录</span>
        </div>

        <div id="histResultsMount"></div>
      </div>
    `;

    const countBadge = host.querySelector("#histCountBadge");
    const resultsMount = host.querySelector("#histResultsMount");

    function renderResults() {
      const f = store.state.historyFilter;
      const filtered = allRecords
        .filter((r) => {
          if (f.query && !r.name.toLowerCase().includes(f.query.toLowerCase())) return false;
          if (f.task !== "all" && r.task !== f.task) return false;
          if (f.source !== "all" && r.source !== f.source) return false;
          return true;
        })
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

      countBadge.textContent = `共 ${filtered.length} 条记录`;
      resultsMount.innerHTML = !filtered.length
        ? `<div class="glass-panel empty-state">
             <svg class="icon"><use href="#i-clock"/></svg>
             <h3 style="margin:0 0 8px;">暂无匹配的可视化记录</h3>
             <p style="margin:0 0 18px;">上传医学影像并接入计算服务后，每次前向分割均会真实记录于此处。</p>
             <button type="button" class="btn btn-primary btn-sm" id="histResetFilterBtn">返回分割工作台</button>
           </div>`
        : `<div class="glass-panel history-table-wrap">
             <table class="cases-list-table">
               <thead>
                 <tr>
                   <th>影像</th><th>数据集</th><th>运行模式</th><th>模型名称</th><th>阈值</th><th>结果来源</th><th>Dice / IoU</th><th>记录时间</th><th>操作</th>
                 </tr>
               </thead>
               <tbody>
                 ${filtered
                   .map(
                     (r) => `
                   <tr>
                     <td>
                       <div style="display:flex;align-items:center;gap:10px;">
                         <img src="${esc(r.thumbUrl || "")}" style="width:44px;height:44px;border-radius:7px;object-fit:cover;border:1px solid var(--border-color);" alt="" />
                         <strong>${esc(r.name)}</strong>
                       </div>
                     </td>
                     <td>${esc(r.dataset)}</td>
                     <td><span class="badge ${r.source === "realtime" ? "badge-ok" : "badge-purple"}">${esc(r.runtimeLabel)}</span></td>
                     <td>VM-UNet</td>
                     <td class="tabular">${Number(r.threshold || 0.5).toFixed(2)}</td>
                     <td class="col-wrap" style="color:var(--text-secondary);">${esc(r.resultSource)}</td>
                     <td class="tabular">${r.hasGt && r.dice !== null ? `${r.dice.toFixed(4)} / ${r.iou.toFixed(4)}` : "—"}</td>
                     <td class="tabular" style="color:var(--text-muted);">${esc(r.recordedAt)}</td>
                     <td>
                       <div style="display:flex;gap:6px;">
                         <button type="button" class="btn btn-primary btn-sm" data-hist-detail="${esc(r.caseId)}">查看详情</button>
                         ${
                           r.deletable
                             ? `<button type="button" class="btn btn-danger btn-sm" data-hist-del="${esc(r.recordId)}">删除</button>`
                             : ""
                         }
                       </div>
                     </td>
                   </tr>`
                   )
                   .join("")}
               </tbody>
             </table>
           </div>`;

      const resetBtn = resultsMount.querySelector("#histResetFilterBtn");
      if (resetBtn) resetBtn.addEventListener("click", () => store.navigate("studio"));

      resultsMount.querySelectorAll("[data-hist-detail]").forEach((b) =>
        b.addEventListener("click", () => {
          store.selectCaseById(b.dataset.histDetail);
          store.navigate("detail");
        })
      );
      resultsMount.querySelectorAll("[data-hist-del]").forEach((b) =>
        b.addEventListener("click", () => store.deleteHistoryRecord(b.dataset.histDel))
      );
    }

    renderResults();

    const applyFilter = (patch) => {
      store.setState({ historyFilter: { ...store.state.historyFilter, ...patch } });
      renderResults();
    };

    const searchInput = host.querySelector("#histSearch");
    let composing = false;
    searchInput.addEventListener("compositionstart", () => {
      composing = true;
    });
    searchInput.addEventListener("compositionend", (e) => {
      composing = false;
      applyFilter({ query: e.target.value });
    });
    searchInput.addEventListener("input", (e) => {
      if (composing || e.isComposing) return;
      applyFilter({ query: e.target.value });
    });
    host.querySelector("#histTask").addEventListener("change", (e) => applyFilter({ task: e.target.value }));
    host.querySelector("#histSource").addEventListener("change", (e) => applyFilter({ source: e.target.value }));
  }

  LumenApp.Pages = LumenApp.Pages || {};
  LumenApp.Pages.renderHistory = renderHistoryPage;
})(window);
