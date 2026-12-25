/* 统一计算服务 API Client（兼容离线演示 / 本地 GPU / 远程 GPU 三种模式） */
(function (global) {
  const LumenApp = (global.LumenApp = global.LumenApp || {});

  const ApiClient = {
    /** 归一化服务地址，去除尾部斜杠 */
    normalizeUrl(url) {
      return String(url || "").trim().replace(/\/+$/, "");
    },

    /** 依据服务端口与主机名推断更贴近实际的运行模式 */
    inferModeFromUrl(baseUrl, fallbackMode = "local") {
      if (!baseUrl) return fallbackMode;
      try {
        const parsed = new URL(baseUrl, global.location.origin);
        const host = parsed.hostname;
        const port = parsed.port || (parsed.protocol === "https:" ? "443" : "80");
        if (port === "18765") return "remote";
        if (host !== "127.0.0.1" && host !== "localhost" && host !== "[::1]") return "remote";
        return fallbackMode === "remote" ? "remote" : "local";
      } catch (_) {
        return fallbackMode;
      }
    },

    /** 生成自动探测候选地址列表（按优先级去重） */
    getDiscoveryCandidates(runtime) {
      const candidates = [];
      const push = (u) => {
        const clean = this.normalizeUrl(u);
        if (!clean || candidates.includes(clean)) return;
        candidates.push(clean);
      };
      if (global.location && global.location.protocol && global.location.protocol.startsWith("http")) {
        push(global.location.origin);
      }
      if (runtime) {
        if (runtime.mode === "remote") {
          push(runtime.remoteUrl);
          push(runtime.localUrl);
        } else {
          push(runtime.localUrl);
          push(runtime.remoteUrl);
        }
      }
      push("http://127.0.0.1:18765");
      push("http://127.0.0.1:8010");
      return candidates;
    },

    resolveBaseUrl(runtime) {
      if (runtime.mode === "offline") return null;
      if (runtime.mode === "local") {
        if (global.location.protocol.startsWith("http") && !runtime.localUrl) {
          return this.normalizeUrl(global.location.origin);
        }
        return this.normalizeUrl(runtime.localUrl || "http://127.0.0.1:8010");
      }
      if (runtime.mode === "remote") {
        return this.normalizeUrl(runtime.remoteUrl || "");
      }
      return null;
    },

    async fetchJson(url, options = {}, timeoutMs = 4000) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(url, { ...options, signal: controller.signal });
        const data = await res.json().catch(() => ({}));
        return { ok: res.ok, status: res.status, data };
      } finally {
        clearTimeout(timer);
      }
    },

    /** 生成标准未连接环境对象 */
    buildOfflineEnv(mode, errorReason = null) {
      return {
        connected: false,
        ready: false,
        mode,
        device: "未检测",
        vram: "未检测",
        framework: "未连接",
        cudaVersion: "—",
        cuda: false,
        errorReason,
        baseUrl: "",
        modelsLoaded: { isic: false, busi: false },
        weights: { isic: false, busi: false },
      };
    },

    /** 探测单个计算服务地址，严格校验响应结构避免误判其他端口进程 */
    async probeEndpoint(baseUrl, mode = "local", timeoutMs = 3000) {
      const base = this.normalizeUrl(baseUrl);
      if (!base) {
        return this.buildOfflineEnv(mode, "未指定计算服务地址");
      }
      try {
        const health = await this.fetchJson(`${base}/api/health`, {}, timeoutMs);
        if (!health.ok) {
          return this.buildOfflineEnv(mode, `服务返回异常状态（HTTP ${health.status}）`);
        }
        const d = health.data;
        if (!d || typeof d.status !== "string" || typeof d.cuda !== "boolean") {
          return this.buildOfflineEnv(mode, "目标端口响应非 UG-SSM 计算服务格式（请排查端口冲突）");
        }
        const ready = d.status === "ready";
        return {
          connected: true,
          ready,
          mode,
          baseUrl: base,
          device: d.device || "未检测",
          vram: d.vram_gb ? `${d.vram_gb} GB` : d.cuda ? "由计算服务返回" : "未检测",
          framework: d.torch_version ? `PyTorch ${d.torch_version}` : "未连接",
          cudaVersion: d.cuda_version || "—",
          cuda: Boolean(d.cuda),
          errorReason: null,
          modelsLoaded: d.models_loaded || { isic: false, busi: false },
          weights: d.weights || { isic: false, busi: false },
        };
      } catch (_) {
        return this.buildOfflineEnv(mode, "无法连接目标服务地址，请确认服务已启动或端口已转发");
      }
    },

    /** 并发探测候选服务地址，自动识别已启动的本地 GPU 或远程转发服务 */
    async discoverService(runtime, timeoutMs = 1500) {
      const candidates = this.getDiscoveryCandidates(runtime);
      const results = await Promise.all(
        candidates.map(async (url) => {
          const guessedMode = this.inferModeFromUrl(url, runtime && runtime.mode !== "offline" ? runtime.mode : "local");
          const env = await this.probeEndpoint(url, guessedMode, timeoutMs);
          return { url, env };
        })
      );
      const readyHit = results.find((item) => item.env.connected && item.env.ready && item.env.cuda);
      if (readyHit) return readyHit;
      const connectedHit = results.find((item) => item.env.connected);
      return connectedHit || null;
    },

    /** 1. 服务健康检测 & 2. 运行环境查询 */
    async checkHealthAndEnv(runtime) {
      const base = this.resolveBaseUrl(runtime);
      if (base === null) {
        return this.buildOfflineEnv("offline");
      }
      if (!base) {
        return this.buildOfflineEnv(runtime.mode, "未指定计算服务地址");
      }
      return this.probeEndpoint(base, runtime.mode, 3500);
    },

    /** 3. 模型状态查询 */
    async fetchModels(runtime) {
      const base = this.resolveBaseUrl(runtime);
      if (base === null) return null;
      try {
        const res = await this.fetchJson(`${base}/api/models`);
        return res.ok ? res.data : null;
      } catch (_) {
        return null;
      }
    },

    /** 3b. 按需预加载下游权重 */
    async preloadModel(runtime, task) {
      const base = this.resolveBaseUrl(runtime);
      if (base === null) return false;
      const form = new FormData();
      form.append("task", task);
      const res = await fetch(`${base}/api/models/load`, { method: "POST", body: form });
      if (!res.ok) return false;
      const data = await res.json().catch(() => ({}));
      return Boolean(data.loaded);
    },

    /** 4. 单次前向分割接口契约（阶段 B 接入真实 GPU 时使用） */
    async segment(runtime, { file, task, threshold }) {
      const base = this.resolveBaseUrl(runtime);
      if (base === null) {
        throw new Error("当前为离线演示模式，请切换至本地 GPU 或远程 GPU 模式并连接计算服务。");
      }
      const form = new FormData();
      form.append("file", file);
      form.append("task", task);
      form.append("threshold", String(threshold));
      const res = await fetch(`${base}/api/segment`, { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail || `分割请求失败 (HTTP ${res.status})`);
      }
      return {
        ...data,
        urls: Object.fromEntries(
          Object.entries(data.urls || {}).map(([k, u]) => [k, u.startsWith("http") ? u : `${base}${u}`])
        ),
      };
    },
  };

  LumenApp.ApiClient = ApiClient;
})(window);
