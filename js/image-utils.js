// ============================================================
//  image-utils.js — 图片压缩、File→DataURL
// ============================================================

import { IMG_MAX_SIZE, IMG_QUALITY } from './config.js';

/**
 * 将 File 转为 data URL
 */
export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * 压缩图片，返回 JPEG data URL
 * @param {string} dataUrl - 原始 data URL
 * @param {number} maxSize - 最大边长
 * @param {number} quality - JPEG 质量 0-1
 * @returns {Promise<string>}
 */
export function compressImage(dataUrl, maxSize = IMG_MAX_SIZE, quality = IMG_QUALITY) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = function () {
      let w = img.naturalWidth || img.width;
      let h = img.naturalHeight || img.height;

      // 缩放
      if (w > maxSize || h > maxSize) {
        const ratio = maxSize / Math.max(w, h);
        w = Math.round(w * ratio);
        h = Math.round(h * ratio);
      }

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');

      // 处理 EXIF 旋转：通过绘制时翻转
      // 简化处理：直接绘制
      ctx.drawImage(img, 0, 0, w, h);

      // 尝试用 EXIF 方向修正（如果浏览器支持 image-orientation）
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => resolve(dataUrl); // 失败时返回原图
    img.src = dataUrl;
  });
}

/**
 * 获取 data URL 的 base64 部分（去掉前缀）
 */
export function getBase64(dataUrl) {
  const idx = dataUrl.indexOf(',');
  return idx >= 0 ? dataUrl.substring(idx + 1) : dataUrl;
}
