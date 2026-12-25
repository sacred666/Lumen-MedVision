/* 基于 IndexedDB 的用户影像资源、标注与可视化历史持久化模块 */
(function (global) {
  const LumenApp = (global.LumenApp = global.LumenApp || {});

  const DB_NAME = "LumenMedVisionDB_v2";
  const DB_VERSION = 1;
  const STORE_CASES = "user_cases";
  const STORE_RECORDS = "viz_records";

  let dbUnavailable = false;

  function openDb() {
    return new Promise((resolve, reject) => {
      if (dbUnavailable || !global.indexedDB) {
        reject(new Error("当前环境不支持或未开放本地持久化存储"));
        return;
      }
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          dbUnavailable = true;
          reject(new Error("本地存储响应超时"));
        }
      }, 450);
      try {
        const req = global.indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (event) => {
          const db = event.target.result;
          if (!db.objectStoreNames.contains(STORE_CASES)) {
            const s = db.createObjectStore(STORE_CASES, { keyPath: "id" });
            s.createIndex("task", "task", { unique: false });
            s.createIndex("fingerprint", "fingerprint", { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_RECORDS)) {
            const r = db.createObjectStore(STORE_RECORDS, { keyPath: "recordId" });
            r.createIndex("createdAt", "createdAt", { unique: false });
          }
        };
        req.onsuccess = () => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve(req.result);
          }
        };
        req.onerror = () => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            dbUnavailable = true;
            reject(req.error || new Error("无法打开本地数据库"));
          }
        };
        req.onblocked = () => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            reject(new Error("本地存储被阻塞"));
          }
        };
      } catch (err) {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          dbUnavailable = true;
          reject(err);
        }
      }
    });
  }

  async function runTx(storeName, mode, worker) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const result = worker(store);
      tx.oncomplete = () => resolve(result && result.result !== undefined ? result.result : result);
      tx.onerror = () => reject(tx.error || new Error("本地数据库读写失败"));
    });
  }

  /** 计算文件简单指纹（名称 + 大小 + 前后字节采样，避免大文件阻塞且兼容 file://） */
  async function computeFingerprint(file) {
    const slice = file.slice(0, Math.min(file.size, 65536));
    const buf = await slice.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let hash = 2166136261;
    for (let i = 0; i < bytes.length; i++) {
      hash ^= bytes[i];
      hash = Math.imul(hash, 16777619);
    }
    return `${file.size}_${(hash >>> 0).toString(16)}`;
  }

  /** 读取图像文件并探测宽高，同时生成可持久化 Blob 与临时预览 URL */
  function probeImageBlob(blob) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight, url });
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("无法解码影像文件"));
      };
      img.src = url;
    });
  }

  /** 将用户上传的 GT 标注图转为 256x256 二值掩码 PNG Blob */
  async function normalizeGtTo256Blob(gtFile) {
    const probe = await probeImageBlob(gtFile);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext("2d");
      const img = new Image();
      await new Promise((res, rej) => {
        img.onload = res;
        img.onerror = rej;
        img.src = probe.url;
      });
      ctx.drawImage(img, 0, 0, 256, 256);
      const imgData = ctx.getImageData(0, 0, 256, 256);
      const data = imgData.data;
      let gtPixels = 0;
      for (let i = 0; i < data.length; i += 4) {
        const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        const fg = lum > 127 ? 255 : 0;
        if (fg) gtPixels++;
        data[i] = fg;
        data[i + 1] = fg;
        data[i + 2] = fg;
        data[i + 3] = 255;
      }
      ctx.putImageData(imgData, 0, 0);
      const outBlob = await new Promise((res) => canvas.toBlob(res, "image/png"));
      return { blob: outBlob, gtPixels };
    } finally {
      URL.revokeObjectURL(probe.url);
    }
  }

  const Storage = {
    async listUserCases() {
      try {
        const items = await runTx(STORE_CASES, "readonly", (s) => s.getAll());
        return (items || []).map((item) => {
          const savedUrls = item.resultUrls || {};
          const origUrl = item.imageBlob ? URL.createObjectURL(item.imageBlob) : (savedUrls.original || "");
          const gtUrl = item.gtBlob ? URL.createObjectURL(item.gtBlob) : (savedUrls.gt || "");
          return {
            ...item,
            urls: {
              original: origUrl,
              gt: gtUrl || null,
              overlay: item.overlayBlob ? URL.createObjectURL(item.overlayBlob) : (savedUrls.overlay || null),
              mask: item.maskBlob ? URL.createObjectURL(item.maskBlob) : (savedUrls.mask || null),
              probability: item.probBlob ? URL.createObjectURL(item.probBlob) : (savedUrls.probability || null),
              npy: savedUrls.npy || null,
              summary: savedUrls.summary || null,
            },
          };
        });
      } catch (_) {
        return [];
      }
    },

    async importCase({ file, task, gtFile = null, existingCases = [] }) {
      const fingerprint = await computeFingerprint(file);
      // Reuse an identical unannotated import. Samples, results and uploads with GT are separate cases.
      const dup = !gtFile && existingCases.find(
        (c) => c.source === "user" && c.task === task && c.fingerprint === fingerprint && !c.hasGt
      );
      if (dup) {
        return { duplicate: true, caseItem: dup };
      }

      const probe = await probeImageBlob(file);
      let gtBlob = null;
      let gtPixels = null;
      if (gtFile) {
        const norm = await normalizeGtTo256Blob(gtFile);
        gtBlob = norm.blob;
        gtPixels = norm.gtPixels;
      }

      const id = `user_${task}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const now = new Date();
      const timeLabel = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

      const record = {
        id,
        task,
        dataset: task === "isic" ? "ISIC 2017" : "BUSI",
        name: file.name,
        stem: file.name.replace(/\.[^.]+$/, ""),
        source: "user",
        fingerprint,
        hasGt: Boolean(gtBlob),
        hasPrediction: false,
        resultSource: "用户导入（待分割计算）",
        rawSize: `${probe.width} × ${probe.height}`,
        outputSize: "—",
        fileSizeBytes: file.size,
        threshold: 0.5,
        forwardMs: null,
        foregroundPixels: null,
        foregroundRatio: null,
        probabilityMean: null,
        dice: null,
        iou: null,
        gtPixels,
        recordedAt: timeLabel,
        createdAt: now.getTime(),
        imageBlob: file,
        gtBlob,
      };

      let persisted = true;
      try {
        await runTx(STORE_CASES, "readwrite", (s) => s.put(record));
      } catch (_) {
        persisted = false;
      }

      return {
        duplicate: false,
        persisted,
        caseItem: {
          ...record,
          urls: {
            original: probe.url,
            gt: gtBlob ? URL.createObjectURL(gtBlob) : null,
            overlay: null,
            mask: null,
            probability: null,
          },
        },
      };
    },

    async attachGtToCase(caseId, gtFile) {
      const norm = await normalizeGtTo256Blob(gtFile);
      try {
        const db = await openDb();
        const item = await runTx(STORE_CASES, "readonly", (s) => s.get(caseId));
        if (item) {
          item.gtBlob = norm.blob;
          item.gtPixels = norm.gtPixels;
          item.hasGt = true;
          await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_CASES, "readwrite");
            tx.objectStore(STORE_CASES).put(item);
            tx.oncomplete = resolve;
            tx.onerror = () => reject(tx.error);
          });
        }
      } catch (_) {}
      return { gtUrl: URL.createObjectURL(norm.blob), gtPixels: norm.gtPixels };
    },

    /** 原地更新用户导入病例的实时推理结果，避免资源库出现重复“待计算”卡片 */
    async updateUserCasePrediction(caseId, patch) {
      try {
        const db = await openDb();
        const item = await runTx(STORE_CASES, "readonly", (s) => s.get(caseId));
        if (!item) return false;
        const merged = {
          ...item,
          source: patch.source || "realtime",
          hasPrediction: true,
          latestResultId: patch.latestResultId || item.latestResultId || null,
          resultSource: patch.resultSource,
          outputSize: patch.outputSize || "256 × 256",
          threshold: patch.threshold,
          forwardMs: patch.forwardMs,
          foregroundPixels: patch.foregroundPixels,
          foregroundRatio: patch.foregroundRatio,
          probabilityMean: patch.probabilityMean,
          dice: patch.dice !== undefined ? patch.dice : item.dice,
          iou: patch.iou !== undefined ? patch.iou : item.iou,
          recordedAt: patch.recordedAt || item.recordedAt,
          resultUrls: patch.resultUrls || item.resultUrls || null,
        };
        await new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_CASES, "readwrite");
          tx.objectStore(STORE_CASES).put(merged);
          tx.oncomplete = resolve;
          tx.onerror = () => reject(tx.error);
        });
        return true;
      } catch (_) {
        return false;
      }
    },

    async removeUserCase(caseId) {
      try {
        await runTx(STORE_CASES, "readwrite", (s) => s.delete(caseId));
      } catch (_) {}
    },

    async listRecords() {
      try {
        const list = await runTx(STORE_RECORDS, "readonly", (s) => s.getAll());
        return (list || []).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      } catch (_) {
        return [];
      }
    },

    async saveRecord(record) {
      try {
        await runTx(STORE_RECORDS, "readwrite", (s) => s.put(record));
      } catch (_) {}
    },

    async deleteRecord(recordId) {
      try {
        await runTx(STORE_RECORDS, "readwrite", (s) => s.delete(recordId));
      } catch (_) {}
    },

    loadRuntimePrefs() {
      const isHttp = Boolean(global.location && global.location.protocol && global.location.protocol.startsWith("http"));
      const originFallback = isHttp ? global.location.origin : "http://127.0.0.1:8010";
      const portMode = isHttp && global.location.port === "18765" ? "remote" : isHttp ? "local" : "offline";
      try {
        const raw = global.localStorage.getItem("lumen_runtime_prefs_v2");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (
            isHttp &&
            (!parsed.remoteUrl || parsed.remoteUrl === "http://127.0.0.1:8000" || parsed.remoteUrl === "http://127.0.0.1:8010") &&
            originFallback !== parsed.remoteUrl
          ) {
            parsed.remoteUrl = originFallback;
          }
          if (isHttp && (!parsed.localUrl || parsed.localUrl === "http://127.0.0.1:8000")) {
            parsed.localUrl = originFallback;
          }
          if (typeof parsed.manualOffline !== "boolean") {
            parsed.manualOffline = false;
          }
          return parsed;
        }
        // 通过计算服务 HTTP 地址打开时默认直连当前服务；本地 file:// 打开默认离线演示并允许自动探测
        return {
          mode: portMode,
          localUrl: isHttp ? originFallback : "http://127.0.0.1:8010",
          remoteUrl: isHttp ? originFallback : "http://127.0.0.1:18765",
          manualOffline: false,
        };
      } catch (_) {
        return { mode: "offline", localUrl: "http://127.0.0.1:8010", remoteUrl: isHttp ? originFallback : "http://127.0.0.1:18765", manualOffline: false };
      }
    },

    saveRuntimePrefs(prefs) {
      try {
        global.localStorage.setItem("lumen_runtime_prefs_v2", JSON.stringify(prefs));
      } catch (_) {}
    },
  };

  LumenApp.Storage = Storage;
})(window);
