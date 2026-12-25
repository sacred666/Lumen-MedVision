/* 轻量级 .npy FP32 概率矩阵解析与 Canvas 实时掩码/叠加/指标计算模块 */
(function (global) {
  const LumenApp = (global.LumenApp = global.LumenApp || {});

  const probCache = new Map();
  const gtMaskCache = new Map();

  /** 解析标准 NumPy v1.0/2.0 float32 二维矩阵字节流 */
  function parseNpyFloat32(buffer) {
    const view = new DataView(buffer);
    if (
      view.getUint8(0) !== 0x93 ||
      String.fromCharCode(view.getUint8(1), view.getUint8(2), view.getUint8(3), view.getUint8(4), view.getUint8(5)) !== "NUMPY"
    ) {
      throw new Error("无效的 NPY 文件头");
    }
    const major = view.getUint8(6);
    const headerLen = major === 1 ? view.getUint16(8, true) : view.getUint32(8, true);
    const dataOffset = (major === 1 ? 10 : 12) + headerLen;
    return new Float32Array(buffer, dataOffset);
  }

  /** 将灰度掩码图像加载并解码为布尔 Uint8Array(65536) */
  async function loadMaskArray(url) {
    if (!url) return null;
    if (gtMaskCache.has(url)) return gtMaskCache.get(url);
    const img = new Image();
    await new Promise((res, rej) => {
      img.onload = res;
      img.onerror = rej;
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, 256, 256);
    // 在 file:// 下如遇 Canvas tainted 限制则优雅捕获返回 null
    const pixels = ctx.getImageData(0, 0, 256, 256).data;
    const arr = new Uint8Array(65536);
    for (let i = 0; i < 65536; i++) {
      arr[i] = pixels[i * 4] > 127 ? 1 : 0;
    }
    gtMaskCache.set(url, arr);
    return arr;
  }

  const MatrixEngine = {
    /** 仅在 HTTP 环境或同源 Blob 下获取真实概率矩阵，file:// 下安全降级 */
    async loadProbabilityMatrix(url) {
      if (!url) return null;
      if (probCache.has(url)) return probCache.get(url);
      if (global.location.protocol === "file:" && !/^(blob:|https?:)/i.test(url)) {
        return null;
      }
      const res = await fetch(url);
      if (!res.ok) return null;
      const buf = await res.arrayBuffer();
      const arr = parseNpyFloat32(buf);
      probCache.set(url, arr);
      return arr;
    },

    /** 基于真实概率矩阵 + 指定阈值 + 真实 GT 掩码，重算二值统计及 Dice/IoU */
    async recomputeWithThreshold({ probMatrix, threshold, gtUrl }) {
      if (!probMatrix || probMatrix.length !== 65536) return null;
      let fg = 0;
      const pred = new Uint8Array(65536);
      for (let i = 0; i < 65536; i++) {
        if (probMatrix[i] >= threshold) {
          pred[i] = 1;
          fg++;
        }
      }
      let dice = null;
      let iou = null;
      if (gtUrl) {
        try {
          const gt = await loadMaskArray(gtUrl);
          if (gt) {
            let inter = 0;
            let gtSum = 0;
            for (let i = 0; i < 65536; i++) {
              if (gt[i]) {
                gtSum++;
                if (pred[i]) inter++;
              }
            }
            const union = fg + gtSum - inter;
            dice = fg + gtSum > 0 ? (2 * inter) / (fg + gtSum) : 0;
            iou = union > 0 ? inter / union : 0;
          }
        } catch (_) {
          // 保持已记录的静态精确值
        }
      }
      return {
        predMask: pred,
        foregroundPixels: fg,
        foregroundRatio: fg / 65536,
        dice,
        iou,
      };
    },

    /** 在指定 Canvas 上绘制动态叠加图或二值掩码（保持红色病灶语义，支持透明度调节） */
    async renderToCanvas({ canvas, mode, origUrl, probMatrix, predMask, gtUrl, alpha = 0.45 }) {
      if (!canvas) return false;
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext("2d");

      try {
        if (mode === "mask" && predMask) {
          const imgData = ctx.createImageData(256, 256);
          const d = imgData.data;
          for (let i = 0; i < 65536; i++) {
            const v = predMask[i] ? 255 : 0;
            const p = i * 4;
            d[p] = v; d[p + 1] = v; d[p + 2] = v; d[p + 3] = 255;
          }
          ctx.putImageData(imgData, 0, 0);
          return true;
        }

        if (mode === "overlay" && origUrl && predMask) {
          const img = new Image();
          await new Promise((res, rej) => {
            img.onload = res; img.onerror = rej; img.src = origUrl;
          });
          ctx.drawImage(img, 0, 0, 256, 256);
          const imgData = ctx.getImageData(0, 0, 256, 256);
          const d = imgData.data;
          const a = Math.max(0.1, Math.min(0.95, alpha));
          for (let i = 0; i < 65536; i++) {
            if (predMask[i]) {
              const p = i * 4;
              d[p] = Math.round(d[p] * (1 - a) + 235 * a);
              d[p + 1] = Math.round(d[p + 1] * (1 - a) + 46 * a);
              d[p + 2] = Math.round(d[p + 2] * (1 - a) + 46 * a);
            }
          }
          ctx.putImageData(imgData, 0, 0);
          return true;
        }

        if (mode === "compare_gt" && origUrl && predMask && gtUrl) {
          const gt = await loadMaskArray(gtUrl);
          if (!gt) return false;
          const img = new Image();
          await new Promise((res, rej) => {
            img.onload = res; img.onerror = rej; img.src = origUrl;
          });
          ctx.drawImage(img, 0, 0, 256, 256);
          const imgData = ctx.getImageData(0, 0, 256, 256);
          const d = imgData.data;
          // 绿色：TP 重叠区域；红色：仅预测（FP）；琥珀金：漏检（FN）
          for (let i = 0; i < 65536; i++) {
            const pVal = predMask[i];
            const gVal = gt[i];
            if (!pVal && !gVal) continue;
            const idx = i * 4;
            let r = 66, g = 214, b = 172;
            if (pVal && !gVal) { r = 238; g = 68; b = 68; }
            else if (!pVal && gVal) { r = 240; g = 185; b = 106; }
            d[idx] = Math.round(d[idx] * 0.45 + r * 0.55);
            d[idx + 1] = Math.round(d[idx + 1] * 0.45 + g * 0.55);
            d[idx + 2] = Math.round(d[idx + 2] * 0.45 + b * 0.55);
          }
          ctx.putImageData(imgData, 0, 0);
          return true;
        }
      } catch (_) {
        return false;
      }
      return false;
    },
  };

  LumenApp.MatrixEngine = MatrixEngine;
})(window);
